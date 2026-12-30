import { createBusinessRuleError } from '../../../shared/types/errors.js';
import { type Paise, toPaise } from '../../../shared/types/money.js';

export interface MemberLedgerInput {
  readonly memberId: string;
  readonly displayName: string;
  readonly paidPaise: Paise;
  readonly sharePaise: Paise;
  readonly settledPaidPaise: Paise;
  readonly settledReceivedPaise: Paise;
}

export interface ComputedMemberBalance {
  readonly memberId: string;
  readonly displayName: string;
  readonly paidPaise: Paise;
  readonly sharePaise: Paise;
  readonly netBalancePaise: Paise;
}

export interface SimplifiedSettlement {
  readonly id: string;
  readonly fromMemberId: string;
  readonly fromName: string;
  readonly toMemberId: string;
  readonly toName: string;
  readonly amountPaise: Paise;
}

export function computeMemberBalances(
  entries: readonly MemberLedgerInput[],
): readonly ComputedMemberBalance[] {
  let netSum = 0;
  const result = entries.map((entry) => {
    // Paying a settlement increases net balance toward 0; receiving decreases positive balance toward 0.
    const net =
      entry.paidPaise -
      entry.sharePaise +
      entry.settledPaidPaise -
      entry.settledReceivedPaise;
    netSum += net;
    return {
      memberId: entry.memberId,
      displayName: entry.displayName,
      paidPaise: entry.paidPaise,
      sharePaise: entry.sharePaise,
      netBalancePaise: toPaise(net),
    };
  });

  if (netSum !== 0) {
    throw createBusinessRuleError(
      `Ledger integrity error: net room balances must sum to 0, got ${netSum} paise.`,
    );
  }

  return result;
}

/**
 * Greedy minimum-transfer debt simplification: matches largest debtor with largest creditor.
 */
export function simplifyDebts(
  balances: readonly ComputedMemberBalance[],
): readonly SimplifiedSettlement[] {
  const debtors = balances
    .filter((b) => b.netBalancePaise < 0)
    .map((b) => ({
      memberId: b.memberId,
      name: b.displayName,
      remaining: Math.abs(b.netBalancePaise) as number,
    }))
    .sort((a, b) => b.remaining - a.remaining || a.memberId.localeCompare(b.memberId));

  const creditors = balances
    .filter((b) => b.netBalancePaise > 0)
    .map((b) => ({
      memberId: b.memberId,
      name: b.displayName,
      remaining: b.netBalancePaise as number,
    }))
    .sort((a, b) => b.remaining - a.remaining || a.memberId.localeCompare(b.memberId));

  const settlements: SimplifiedSettlement[] = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    if (!debtor || !creditor) {
      break;
    }

    const transfer = Math.min(debtor.remaining, creditor.remaining);
    if (transfer > 0) {
      settlements.push({
        id: `${debtor.memberId}->${creditor.memberId}`,
        fromMemberId: debtor.memberId,
        fromName: debtor.name,
        toMemberId: creditor.memberId,
        toName: creditor.name,
        amountPaise: toPaise(transfer),
      });
    }

    debtor.remaining -= transfer;
    creditor.remaining -= transfer;

    if (debtor.remaining === 0) {
      i += 1;
    }
    if (creditor.remaining === 0) {
      j += 1;
    }
  }

  return settlements;
}
