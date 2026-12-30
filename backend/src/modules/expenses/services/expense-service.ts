import { and, desc, eq } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  expenseCategories,
  expensePayers,
  expenses,
  expenseSplits,
  roomMembers,
  settlements,
} from '../../../infrastructure/database/schema.js';
import { createBusinessRuleError } from '../../../shared/types/errors.js';
import { toPaise } from '../../../shared/types/money.js';
import {
  computeMemberBalances,
  simplifyDebts,
} from '../../settlements/domain/debt-simplifier.js';
import { calculateExpenseSplits, type SplitMethod, type SplitParticipantInput } from '../domain/split-engine.js';

export async function getRoomExpensesOverview(roomId: string) {
  const db = requireDb();

  const [membersRows, expenseRows, payerRows, splitRows, settlementRows] = await Promise.all([
    db
      .select({
        id: roomMembers.id,
        displayName: roomMembers.displayName,
      })
      .from(roomMembers)
      .where(eq(roomMembers.roomId, roomId)),
    db
      .select({
        id: expenses.id,
        title: expenses.title,
        amountPaise: expenses.amountPaise,
        splitMethod: expenses.splitMethod,
        occurredAt: expenses.occurredAt,
        notes: expenses.notes,
        categoryName: expenseCategories.name,
      })
      .from(expenses)
      .innerJoin(expenseCategories, eq(expenses.categoryId, expenseCategories.id))
      .where(eq(expenses.roomId, roomId))
      .orderBy(desc(expenses.occurredAt), desc(expenses.createdAt)),
    db
      .select({
        expenseId: expensePayers.expenseId,
        memberId: expensePayers.roomMemberId,
        paidPaise: expensePayers.paidPaise,
      })
      .from(expensePayers)
      .where(eq(expensePayers.roomId, roomId)),
    db
      .select({
        expenseId: expenseSplits.expenseId,
        memberId: expenseSplits.roomMemberId,
        sharePaise: expenseSplits.sharePaise,
      })
      .from(expenseSplits)
      .where(eq(expenseSplits.roomId, roomId)),
    db
      .select({
        fromMemberId: settlements.fromMemberId,
        toMemberId: settlements.toMemberId,
        amountPaise: settlements.amountPaise,
      })
      .from(settlements)
      .where(eq(settlements.roomId, roomId)),
  ]);

  const memberNameById = new Map(membersRows.map((m) => [m.id, m.displayName]));
  const paidByMember = new Map<string, number>();
  const shareByMember = new Map<string, number>();
  const settledPaidByMember = new Map<string, number>();
  const settledReceivedByMember = new Map<string, number>();

  for (const p of payerRows) {
    paidByMember.set(p.memberId, (paidByMember.get(p.memberId) ?? 0) + p.paidPaise);
  }
  for (const s of splitRows) {
    shareByMember.set(s.memberId, (shareByMember.get(s.memberId) ?? 0) + s.sharePaise);
  }
  for (const st of settlementRows) {
    settledPaidByMember.set(
      st.fromMemberId,
      (settledPaidByMember.get(st.fromMemberId) ?? 0) + st.amountPaise,
    );
    settledReceivedByMember.set(
      st.toMemberId,
      (settledReceivedByMember.get(st.toMemberId) ?? 0) + st.amountPaise,
    );
  }

  const balances = computeMemberBalances(
    membersRows.map((m) => ({
      memberId: m.id,
      displayName: m.displayName,
      paidPaise: toPaise(paidByMember.get(m.id) ?? 0),
      sharePaise: toPaise(shareByMember.get(m.id) ?? 0),
      settledPaidPaise: toPaise(settledPaidByMember.get(m.id) ?? 0),
      settledReceivedPaise: toPaise(settledReceivedByMember.get(m.id) ?? 0),
    })),
  );

  const suggestedSettlements = simplifyDebts(balances);

  const mappedExpenses = expenseRows.map((exp) => {
    const paidByNames = payerRows
      .filter((p) => p.expenseId === exp.id)
      .map((p) => memberNameById.get(p.memberId) ?? 'Member');
    const participantNames = splitRows
      .filter((s) => s.expenseId === exp.id)
      .map((s) => memberNameById.get(s.memberId) ?? 'Member');

    return {
      id: exp.id,
      title: exp.title,
      category: exp.categoryName,
      amountPaise: exp.amountPaise,
      paidByNames,
      participantNames,
      splitMethod: exp.splitMethod,
      occurredAt: exp.occurredAt,
      notes: exp.notes ?? undefined,
    };
  });

  return {
    expenses: mappedExpenses,
    balances: [...balances],
    suggestedSettlements: [...suggestedSettlements],
  };
}

export interface CreateExpenseInput {
  readonly roomId: string;
  readonly actorMemberId: string;
  readonly actorDisplayName: string;
  readonly title: string;
  readonly amountPaise: number;
  readonly categoryName: string;
  readonly paidByMemberId: string;
  readonly participantIds: readonly string[];
  readonly participantSplits?: readonly SplitParticipantInput[];
  readonly splitMethod: SplitMethod;
  readonly occurredAt: string;
  readonly notes?: string;
  readonly idempotencyKey: string;
}

export async function createRoomExpense(input: CreateExpenseInput) {
  const db = requireDb();
  const totalPaise = toPaise(input.amountPaise);

  // Idempotency guard: return existing expense if already recorded for this room.
  const existing = await db
    .select({ id: expenses.id })
    .from(expenses)
    .where(and(eq(expenses.roomId, input.roomId), eq(expenses.idempotencyKey, input.idempotencyKey)))
    .limit(1);

  if (existing[0]) {
    return { expenseId: existing[0].id, deduplicated: true };
  }

  const roomMemberRows = await db
    .select({ id: roomMembers.id })
    .from(roomMembers)
    .where(and(eq(roomMembers.roomId, input.roomId), eq(roomMembers.isActive, true)));

  const activeMemberIds = new Set(roomMemberRows.map((m) => m.id));
  if (!activeMemberIds.has(input.paidByMemberId)) {
    throw createBusinessRuleError('Payer must be an active member of this room.');
  }
  const splitInputs: readonly SplitParticipantInput[] =
    input.participantSplits && input.participantSplits.length > 0
      ? input.participantSplits
      : input.participantIds.map((memberId) => ({ memberId }));

  for (const participant of splitInputs) {
    if (!activeMemberIds.has(participant.memberId)) {
      throw createBusinessRuleError('All split participants must belong to this room.');
    }
  }

  const computedSplits = calculateExpenseSplits(
    totalPaise,
    input.splitMethod,
    splitInputs,
  );

  const billingMonth = input.occurredAt.slice(0, 7);

  const result = await db.transaction(async (tx) => {
    const existingCats = await tx
      .select({ id: expenseCategories.id })
      .from(expenseCategories)
      .where(
        and(
          eq(expenseCategories.roomId, input.roomId),
          eq(expenseCategories.name, input.categoryName.trim()),
        ),
      )
      .limit(1);

    let categoryId = existingCats[0]?.id;
    if (!categoryId) {
      const [createdCat] = await tx
        .insert(expenseCategories)
        .values({
          roomId: input.roomId,
          name: input.categoryName.trim(),
          isSystem: false,
        })
        .returning({ id: expenseCategories.id });
      categoryId = createdCat?.id;
    }

    if (!categoryId) {
      throw createBusinessRuleError('Unable to resolve expense category.');
    }

    const [createdExpense] = await tx
      .insert(expenses)
      .values({
        roomId: input.roomId,
        categoryId,
        title: input.title.trim(),
        amountPaise: totalPaise,
        splitMethod: input.splitMethod,
        occurredAt: input.occurredAt,
        billingMonth,
        notes: input.notes?.trim() || null,
        idempotencyKey: input.idempotencyKey,
        createdByMemberId: input.actorMemberId,
      })
      .returning({ id: expenses.id });

    if (!createdExpense) {
      throw createBusinessRuleError('Failed to save expense.');
    }

    await tx.insert(expensePayers).values({
      roomId: input.roomId,
      expenseId: createdExpense.id,
      roomMemberId: input.paidByMemberId,
      paidPaise: totalPaise,
    });

    await tx.insert(expenseSplits).values(
      computedSplits.map((s) => ({
        roomId: input.roomId,
        expenseId: createdExpense.id,
        roomMemberId: s.memberId,
        sharePaise: s.sharePaise,
      })),
    );

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'EXPENSE_ADDED',
      entityType: 'expense',
      entityId: createdExpense.id,
      summary: `${input.actorDisplayName} added ₹${(totalPaise / 100).toFixed(2).replace(/\.00$/, '')} expense (${input.title.trim()})`,
    });

    return { expenseId: createdExpense.id, deduplicated: false };
  });

  return result;
}
