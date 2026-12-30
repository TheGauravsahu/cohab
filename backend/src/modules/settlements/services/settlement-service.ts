import { and, eq } from 'drizzle-orm';
import { requireDb } from '../../../infrastructure/database/client.js';
import {
  activityLogs,
  roomMembers,
  settlements,
} from '../../../infrastructure/database/schema.js';
import { createBusinessRuleError } from '../../../shared/types/errors.js';
import { toPaise } from '../../../shared/types/money.js';

export async function recordSettlement(input: {
  readonly roomId: string;
  readonly actorMemberId: string;
  readonly fromMemberId: string;
  readonly toMemberId: string;
  readonly amountPaise: number;
  readonly billingMonth: string;
  readonly idempotencyKey: string;
}) {
  const db = requireDb();
  const amountPaise = toPaise(input.amountPaise);
  if (amountPaise <= 0) {
    throw createBusinessRuleError('Settlement amount must be greater than zero.');
  }
  if (input.fromMemberId === input.toMemberId) {
    throw createBusinessRuleError('Sender and recipient must be different room members.');
  }

  const existing = await db
    .select({ id: settlements.id })
    .from(settlements)
    .where(
      and(eq(settlements.roomId, input.roomId), eq(settlements.idempotencyKey, input.idempotencyKey)),
    )
    .limit(1);

  if (existing[0]) {
    return { settlementId: existing[0].id, deduplicated: true };
  }

  const membersRows = await db
    .select({ id: roomMembers.id, displayName: roomMembers.displayName })
    .from(roomMembers)
    .where(eq(roomMembers.roomId, input.roomId));

  const memberMap = new Map(membersRows.map((m) => [m.id, m.displayName]));
  const fromName = memberMap.get(input.fromMemberId);
  const toName = memberMap.get(input.toMemberId);

  if (!fromName || !toName) {
    throw createBusinessRuleError('Both settlement members must belong to this room.');
  }

  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(settlements)
      .values({
        roomId: input.roomId,
        fromMemberId: input.fromMemberId,
        toMemberId: input.toMemberId,
        amountPaise,
        billingMonth: input.billingMonth,
        idempotencyKey: input.idempotencyKey,
      })
      .returning({ id: settlements.id });

    if (!created) {
      throw createBusinessRuleError('Failed to record settlement.');
    }

    await tx.insert(activityLogs).values({
      roomId: input.roomId,
      actorMemberId: input.actorMemberId,
      actionType: 'SETTLEMENT_RECORDED',
      entityType: 'settlement',
      entityId: created.id,
      summary: `${fromName} settled ₹${(amountPaise / 100).toFixed(2).replace(/\.00$/, '')} with ${toName}`,
    });

    return { settlementId: created.id, deduplicated: false };
  });
}
