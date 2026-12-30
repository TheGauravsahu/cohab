import type { Paise } from '@/shared/types/domain';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function formatInrFromPaise(paise: Paise): string {
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const rupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;
  const decimalValue = remPaise === 0 ? rupees : Number(`${rupees}.${String(remPaise).padStart(2, '0')}`);
  const formatted = inrFormatter.format(decimalValue);
  return isNegative ? `−${formatted}` : formatted;
}

export function formatSignedInrFromPaise(paise: Paise): string {
  if (paise > 0) {
    return `+${formatInrFromPaise(paise)}`;
  }
  return formatInrFromPaise(paise);
}

/**
 * Parses a decimal rupee input string into integer paise without floating-point arithmetic.
 */
export function parseRupeesToPaise(input: string): Paise | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }
  const [wholePart = '0', fracPart = ''] = trimmed.split('.');
  const rupees = Number.parseInt(wholePart, 10);
  const paise = Number.parseInt(fracPart.padEnd(2, '0'), 10);
  const total = rupees * 100 + paise;
  return Number.isSafeInteger(total) && total > 0 ? total : null;
}

/**
 * Deterministic equal split in integer paise so SUM(shares) === totalPaise.
 */
export function splitEquallyPaise(totalPaise: Paise, participantCount: number): readonly Paise[] {
  if (participantCount <= 0) {
    return [];
  }
  const base = Math.floor(totalPaise / participantCount);
  const remainder = totalPaise % participantCount;
  return Array.from({ length: participantCount }, (_, index) =>
    index < remainder ? base + 1 : base,
  );
}
