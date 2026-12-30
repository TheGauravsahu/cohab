import { describe, expect, it } from 'vitest';
import { toPaise } from '../../../shared/types/money.js';
import { calculateExpenseSplits } from '../domain/split-engine.js';

describe('calculateExpenseSplits', () => {
  it('distributes equal split with deterministic paise remainder (₹100 / 3)', () => {
    const splits = calculateExpenseSplits(toPaise(10000), 'EQUAL', [
      { memberId: 'a' },
      { memberId: 'b' },
      { memberId: 'c' },
    ]);

    expect(splits).toEqual([
      { memberId: 'a', sharePaise: 3334 },
      { memberId: 'b', sharePaise: 3333 },
      { memberId: 'c', sharePaise: 3333 },
    ]);
    const total = splits.reduce((acc, s) => acc + s.sharePaise, 0);
    expect(total).toBe(10000);
  });

  it('handles percentage splits summing to 100%', () => {
    const splits = calculateExpenseSplits(toPaise(100000), 'PERCENTAGE', [
      { memberId: 'a', value: 50 },
      { memberId: 'b', value: 30 },
      { memberId: 'c', value: 20 },
    ]);

    expect(splits).toEqual([
      { memberId: 'a', sharePaise: 50000 },
      { memberId: 'b', sharePaise: 30000 },
      { memberId: 'c', sharePaise: 20000 },
    ]);
  });

  it('rejects percentage splits not summing to 100%', () => {
    expect(() =>
      calculateExpenseSplits(toPaise(10000), 'PERCENTAGE', [
        { memberId: 'a', value: 50 },
        { memberId: 'b', value: 40 },
      ]),
    ).toThrow(/100%/);
  });

  it('validates exact splits equal totalPaise', () => {
    const splits = calculateExpenseSplits(toPaise(48000), 'EXACT', [
      { memberId: 'a', value: 20000 },
      { memberId: 'b', value: 28000 },
    ]);
    expect(splits.reduce((acc, s) => acc + s.sharePaise, 0)).toBe(48000);

    expect(() =>
      calculateExpenseSplits(toPaise(48000), 'EXACT', [
        { memberId: 'a', value: 20000 },
        { memberId: 'b', value: 20000 },
      ]),
    ).toThrow(/exact expense total/i);
  });

  it('handles unequal weight splits without losing paise', () => {
    const splits = calculateExpenseSplits(toPaise(1000), 'UNEQUAL', [
      { memberId: 'a', value: 2 },
      { memberId: 'b', value: 1 },
    ]);
    expect(splits.reduce((acc, s) => acc + s.sharePaise, 0)).toBe(1000);
    expect(splits[0]?.sharePaise).toBe(667);
    expect(splits[1]?.sharePaise).toBe(333);
  });
});
