import { createBusinessRuleError } from '../../../shared/types/errors.js';
import { type Paise, sumPaise, toPaise } from '../../../shared/types/money.js';

export type SplitMethod = 'EQUAL' | 'UNEQUAL' | 'PERCENTAGE' | 'EXACT';

export interface SplitParticipantInput {
  readonly memberId: string;
  /** Used for UNEQUAL (integer weight), PERCENTAGE (percentage 0..100, up to 2 decimals scaled or integer), or EXACT (integer paise). */
  readonly value?: number;
}

export interface ComputedMemberSplit {
  readonly memberId: string;
  readonly sharePaise: Paise;
}

/**
 * Deterministically allocates remainder paise one by one in participant order
 * so SUM(shares) === totalPaise without floating-point rounding drift.
 */
function distributeByWeights(
  totalPaise: Paise,
  participants: readonly { readonly memberId: string; readonly weight: number }[],
): readonly ComputedMemberSplit[] {
  let weightSum = 0;
  for (const p of participants) {
    if (!Number.isFinite(p.weight) || p.weight < 0) {
      throw createBusinessRuleError('Split weights must be non-negative finite numbers.');
    }
    weightSum += p.weight;
  }
  if (weightSum <= 0) {
    throw createBusinessRuleError('Total split weight must be greater than zero.');
  }

  let allocated = 0;
  const rows = participants.map((p) => {
    const exactNumerator = totalPaise * p.weight;
    const floorShare = Math.floor(exactNumerator / weightSum);
    const remainderNumerator = exactNumerator % weightSum;
    allocated += floorShare;
    return {
      memberId: p.memberId,
      share: floorShare,
      remainderNumerator,
    };
  });

  let remainingPaise = totalPaise - allocated;
  // Deterministic tie-breaking: largest remainder first, preserving original order on ties.
  const rankedIndices = rows
    .map((row, index) => ({ index, remainderNumerator: row.remainderNumerator }))
    .sort((a, b) => b.remainderNumerator - a.remainderNumerator || a.index - b.index);

  for (const entry of rankedIndices) {
    if (remainingPaise <= 0) {
      break;
    }
    const target = rows[entry.index];
    if (target) {
      target.share += 1;
      remainingPaise -= 1;
    }
  }

  return rows.map((row) => ({
    memberId: row.memberId,
    sharePaise: toPaise(row.share),
  }));
}

export function calculateExpenseSplits(
  totalPaise: Paise,
  method: SplitMethod,
  participants: readonly SplitParticipantInput[],
): readonly ComputedMemberSplit[] {
  if (totalPaise <= 0) {
    throw createBusinessRuleError('Expense total must be greater than zero paise.');
  }
  if (participants.length === 0) {
    throw createBusinessRuleError('At least one split participant is required.');
  }

  const uniqueIds = new Set(participants.map((p) => p.memberId));
  if (uniqueIds.size !== participants.length) {
    throw createBusinessRuleError('Duplicate participants are not allowed in a single split.');
  }

  switch (method) {
    case 'EQUAL': {
      return distributeByWeights(
        totalPaise,
        participants.map((p) => ({ memberId: p.memberId, weight: 1 })),
      );
    }

    case 'UNEQUAL': {
      const weighted = participants.map((p) => {
        if (p.value === undefined || !Number.isInteger(p.value) || p.value < 0) {
          throw createBusinessRuleError('Unequal split requires non-negative integer share weights.');
        }
        return { memberId: p.memberId, weight: p.value };
      });
      return distributeByWeights(totalPaise, weighted);
    }

    case 'PERCENTAGE': {
      let totalBps = 0;
      const weighted = participants.map((p) => {
        if (p.value === undefined || !Number.isFinite(p.value) || p.value < 0) {
          throw createBusinessRuleError('Percentage split requires non-negative percentages.');
        }
        const bps = Math.round(p.value * 100);
        totalBps += bps;
        return { memberId: p.memberId, weight: bps };
      });
      if (totalBps !== 10000) {
        throw createBusinessRuleError('Percentage split values must sum to exactly 100%.');
      }
      return distributeByWeights(totalPaise, weighted);
    }

    case 'EXACT': {
      const exactSplits = participants.map((p) => {
        if (p.value === undefined || !Number.isSafeInteger(p.value) || p.value < 0) {
          throw createBusinessRuleError('Exact split requires non-negative integer paise amounts.');
        }
        return {
          memberId: p.memberId,
          sharePaise: toPaise(p.value),
        };
      });
      const sum = sumPaise(exactSplits.map((s) => s.sharePaise));
      if (sum !== totalPaise) {
        throw createBusinessRuleError('Exact split amounts must sum to the exact expense total.');
      }
      return exactSplits;
    }

    default: {
      const _exhaustive: never = method;
      return _exhaustive;
    }
  }
}
