import { describe, expect, it } from 'vitest';
import { toPaise } from '../../../shared/types/money.js';
import { computeMemberBalances, simplifyDebts } from '../domain/debt-simplifier.js';

describe('debt-simplifier', () => {
  it('computes Room 404 balances and minimizes settlements to 2 transfers', () => {
    const balances = computeMemberBalances([
      {
        memberId: 'alex',
        displayName: 'Alex',
        paidPaise: toPaise(500000),
        sharePaise: toPaise(300000),
        settledPaidPaise: toPaise(0),
        settledReceivedPaise: toPaise(0),
      },
      {
        memberId: 'rahul',
        displayName: 'Rahul',
        paidPaise: toPaise(300000),
        sharePaise: toPaise(300000),
        settledPaidPaise: toPaise(0),
        settledReceivedPaise: toPaise(0),
      },
      {
        memberId: 'rohit',
        displayName: 'Rohit',
        paidPaise: toPaise(200000),
        sharePaise: toPaise(300000),
        settledPaidPaise: toPaise(0),
        settledReceivedPaise: toPaise(0),
      },
      {
        memberId: 'vivek',
        displayName: 'Vivek',
        paidPaise: toPaise(200000),
        sharePaise: toPaise(300000),
        settledPaidPaise: toPaise(0),
        settledReceivedPaise: toPaise(0),
      },
    ]);

    const suggestions = simplifyDebts(balances);
    expect(suggestions).toEqual([
      {
        id: 'rohit->alex',
        fromMemberId: 'rohit',
        fromName: 'Rohit',
        toMemberId: 'alex',
        toName: 'Alex',
        amountPaise: 100000,
      },
      {
        id: 'vivek->alex',
        fromMemberId: 'vivek',
        fromName: 'Vivek',
        toMemberId: 'alex',
        toName: 'Alex',
        amountPaise: 100000,
      },
    ]);
  });

  it('reduces balances accurately after a partial settlement', () => {
    const balances = computeMemberBalances([
      {
        memberId: 'alex',
        displayName: 'Alex',
        paidPaise: toPaise(500000),
        sharePaise: toPaise(300000),
        settledPaidPaise: toPaise(0),
        settledReceivedPaise: toPaise(50000),
      },
      {
        memberId: 'rohit',
        displayName: 'Rohit',
        paidPaise: toPaise(100000),
        sharePaise: toPaise(300000),
        settledPaidPaise: toPaise(50000),
        settledReceivedPaise: toPaise(0),
      },
    ]);

    expect(balances[0]?.netBalancePaise).toBe(150000);
    expect(balances[1]?.netBalancePaise).toBe(-150000);
    const suggestions = simplifyDebts(balances);
    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.amountPaise).toBe(150000);
  });

  it('throws if room balances fail net-zero invariant', () => {
    expect(() =>
      computeMemberBalances([
        {
          memberId: 'a',
          displayName: 'A',
          paidPaise: toPaise(1000),
          sharePaise: toPaise(500),
          settledPaidPaise: toPaise(0),
          settledReceivedPaise: toPaise(0),
        },
      ]),
    ).toThrow(/sum to 0/i);
  });
});
