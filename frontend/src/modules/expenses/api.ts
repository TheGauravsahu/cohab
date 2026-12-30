import { apiRequest } from '@/shared/api/client';
import type {
  ExpenseRecord,
  MemberBalanceSummary,
  SplitMethod,
  SuggestedSettlement,
} from '@/shared/types/domain';

export interface ExpensesOverviewResponse {
  readonly expenses: readonly ExpenseRecord[];
  readonly balances: readonly MemberBalanceSummary[];
  readonly suggestedSettlements: readonly SuggestedSettlement[];
}

export interface CreateExpensePayload {
  readonly title: string;
  readonly amountPaise: number;
  readonly categoryName: string;
  readonly paidByMemberId: string;
  readonly participantIds: readonly string[];
  readonly participantSplits?: readonly { readonly memberId: string; readonly value?: number }[];
  readonly splitMethod: SplitMethod;
  readonly occurredAt: string;
  readonly notes?: string;
  readonly idempotencyKey: string;
}

export interface RecordSettlementPayload {
  readonly fromMemberId: string;
  readonly toMemberId: string;
  readonly amountPaise: number;
  readonly billingMonth: string;
  readonly idempotencyKey: string;
}

export function fetchExpensesOverview(): Promise<ExpensesOverviewResponse> {
  return apiRequest<ExpensesOverviewResponse>('/rooms/current/expenses');
}

export function createExpense(
  payload: CreateExpensePayload,
): Promise<{ expenseId: string; deduplicated: boolean }> {
  return apiRequest<{ expenseId: string; deduplicated: boolean }>('/rooms/current/expenses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function recordSettlement(
  payload: RecordSettlementPayload,
): Promise<{ settlementId: string; deduplicated: boolean }> {
  return apiRequest<{ settlementId: string; deduplicated: boolean }>(
    '/rooms/current/settlements',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
