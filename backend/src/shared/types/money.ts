/**
 * Monetary amounts are always stored and computed in integer minor units (paise).
 * Example: ₹100.50 === 10050 paise.
 * Floating-point arithmetic is forbidden for financial calculations.
 */
export type Paise = number & { readonly __brand: 'Paise' };

export function toPaise(integerPaise: number): Paise {
  if (!Number.isSafeInteger(integerPaise)) {
    throw new RangeError(`Expected safe integer paise value, received: ${integerPaise}`);
  }
  return integerPaise as Paise;
}

export function sumPaise(amounts: readonly Paise[]): Paise {
  let total = 0;
  for (const amount of amounts) {
    total += amount;
  }
  return toPaise(total);
}
