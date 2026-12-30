import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { createExpense } from '@/modules/expenses/api';
import { fetchRoomOverview } from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import {
  ButtonSpinner,
  ErrorBanner,
  LoadingSkeleton,
} from '@/shared/components/StateFeedback';
import { CONCEPT_MEMBERS } from '@/shared/data/concept-preview';
import type { RoomMemberSummary, SplitMethod } from '@/shared/types/domain';
import { formatInrFromPaise, parseRupeesToPaise, splitEquallyPaise } from '@/shared/utils/money';
import { useSessionStore } from '@/stores/session-store';

const CATEGORIES = [
  'Milk and groceries',
  'Rent',
  'Electricity',
  'Wi-Fi',
  'Gas',
  'Water',
  'Food',
  'Cleaning supplies',
  'Entertainment',
  'Transportation',
] as const;

const AddExpenseSchema = z.object({
  title: z.string().trim().min(2, 'Enter a short title such as Milk and groceries.'),
  amountText: z.string().trim().refine((val) => parseRupeesToPaise(val) !== null, {
    message: 'Enter a valid amount in rupees (e.g. 480 or 100.50).',
  }),
  category: z.string().min(1, 'Select a category.'),
  paidById: z.string().min(1, 'Select who paid.'),
  participantIds: z.array(z.string()).min(1, 'Select at least one participant.'),
});

export function AddExpensePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isPreviewConceptEnabled = useSessionStore((s) => s.isPreviewConceptEnabled);

  const overviewQuery = useQuery({
    queryKey: ['room-overview'],
    queryFn: fetchRoomOverview,
    enabled: !isPreviewConceptEnabled,
    retry: false,
  });

  const members: readonly RoomMemberSummary[] = isPreviewConceptEnabled
    ? CONCEPT_MEMBERS
    : (overviewQuery.data?.members.filter((m) => m.isActive) ?? []);

  const [title, setTitle] = useState('');
  const [amountText, setAmountText] = useState('');
  const [category, setCategory] = useState<string>(CATEGORIES[0]);
  const [paidById, setPaidById] = useState<string>('');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [splitMethod, setSplitMethod] = useState<SplitMethod>('EQUAL');
  const [splitValues, setSplitValues] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (members.length > 0) {
      if (!paidById || !members.some((m) => m.id === paidById)) {
        setPaidById(members[0]!.id);
      }
      if (participantIds.length === 0) {
        setParticipantIds(members.map((m) => m.id));
      }
    }
  }, [members, paidById, participantIds.length]);

  const createMutation = useMutation({
    mutationFn: createExpense,
    onSuccess: () => {
      toast.success('Expense saved');
      void queryClient.invalidateQueries({ queryKey: ['expenses-overview'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
      void navigate({ to: '/expenses' });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const parsedPaise = useMemo(() => parseRupeesToPaise(amountText), [amountText]);
  const equalShares = useMemo(() => {
    if (parsedPaise === null || participantIds.length === 0) {
      return [];
    }
    return splitEquallyPaise(parsedPaise, participantIds.length);
  }, [parsedPaise, participantIds.length]);

  const toggleParticipant = (memberId: string) => {
    setParticipantIds((prev) =>
      prev.includes(memberId) ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    );
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createMutation.reset();

    const parsed = AddExpenseSchema.safeParse({
      title,
      amountText,
      category,
      paidById,
      participantIds,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    const amountPaise = parseRupeesToPaise(parsed.data.amountText);
    if (amountPaise === null) {
      return;
    }

    let participantSplits: { memberId: string; value?: number }[] | undefined;
    if (splitMethod !== 'EQUAL') {
      participantSplits = [];
      for (const memberId of parsed.data.participantIds) {
        const rawVal = (splitValues[memberId] ?? '').trim();
        if (splitMethod === 'EXACT') {
          const exactPaise = parseRupeesToPaise(rawVal);
          if (exactPaise === null && rawVal !== '0' && rawVal !== '0.00') {
            setErrors({ splitValues: 'Enter valid rupee amounts for every selected member.' });
            return;
          }
          participantSplits.push({ memberId, value: exactPaise ?? 0 });
        } else if (splitMethod === 'PERCENTAGE') {
          const pct = Number(rawVal);
          if (!Number.isFinite(pct) || pct < 0) {
            setErrors({ splitValues: 'Enter valid percentages for every selected member.' });
            return;
          }
          participantSplits.push({ memberId, value: pct });
        } else {
          const weight = Number(rawVal);
          if (!Number.isInteger(weight) || weight < 0) {
            setErrors({ splitValues: 'Enter whole-number share weights for every selected member.' });
            return;
          }
          participantSplits.push({ memberId, value: weight });
        }
      }

      if (splitMethod === 'EXACT') {
        const sumExact = participantSplits.reduce((acc, s) => acc + (s.value ?? 0), 0);
        if (sumExact !== amountPaise) {
          setErrors({ splitValues: 'Exact member amounts must add up to the full bill total.' });
          return;
        }
      }
      if (splitMethod === 'PERCENTAGE') {
        const sumPct = participantSplits.reduce((acc, s) => acc + Math.round((s.value ?? 0) * 100), 0);
        if (sumPct !== 10000) {
          setErrors({ splitValues: 'Percentages must add up to 100%.' });
          return;
        }
      }
    }

    setErrors({});
    if (isPreviewConceptEnabled) {
      toast.info('Turn off Preview mode and sign in to save expenses.');
      return;
    }

    createMutation.mutate({
      title: parsed.data.title,
      amountPaise,
      categoryName: parsed.data.category,
      paidByMemberId: parsed.data.paidById,
      participantIds: parsed.data.participantIds,
      participantSplits,
      splitMethod,
      occurredAt: new Date().toISOString().slice(0, 10),
      notes: notes.trim() || undefined,
      idempotencyKey: crypto.randomUUID(),
    });
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <header className="space-y-1 border-b border-[var(--color-rule)] pb-4">
        <h1>Add expense</h1>
        <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
          Amounts convert directly to integer paise so splits always sum to the exact bill.
        </p>
      </header>

      {!isPreviewConceptEnabled && overviewQuery.isLoading ? <LoadingSkeleton rows={3} /> : null}

      {!isPreviewConceptEnabled && overviewQuery.isError ? (
        <ErrorBanner error={overviewQuery.error} onRetry={() => void overviewQuery.refetch()} />
      ) : null}

      {createMutation.isError ? <ErrorBanner error={createMutation.error} /> : null}

      <form onSubmit={handleSubmit} noValidate className="surface-panel p-5 space-y-4">
        <div className="space-y-1">
          <label htmlFor="exp-title" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
            Expense title (required)
          </label>
          <input
            id="exp-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Milk and groceries"
            aria-required="true"
            aria-invalid={Boolean(errors.title)}
            aria-describedby="exp-title-help"
            className="field-input"
          />
          <p id="exp-title-help" className={`field-helper ${errors.title ? 'field-helper--error' : ''}`}>
            {errors.title ?? ''}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="exp-amount" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
              Amount in ₹ (required)
            </label>
            <input
              id="exp-amount"
              type="text"
              inputMode="decimal"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="480"
              aria-required="true"
              aria-invalid={Boolean(errors.amountText)}
              aria-describedby="exp-amount-help"
              className="field-input font-mono-num"
            />
            <p id="exp-amount-help" className={`field-helper ${errors.amountText ? 'field-helper--error' : ''}`}>
              {errors.amountText ?? ''}
            </p>
          </div>

          <div className="space-y-1">
            <label htmlFor="exp-category" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
              Category
            </label>
            <select
              id="exp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="field-input"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <p className="field-helper" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label htmlFor="exp-payer" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
              Paid by
            </label>
            <select
              id="exp-payer"
              value={paidById}
              onChange={(e) => setPaidById(e.target.value)}
              disabled={members.length === 0}
              className="field-input"
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.displayName}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor="exp-method" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
              Split method
            </label>
            <select
              id="exp-method"
              value={splitMethod}
              onChange={(e) => setSplitMethod(e.target.value as SplitMethod)}
              className="field-input"
            >
              <option value="EQUAL">Equal split</option>
              <option value="UNEQUAL">Unequal split (shares)</option>
              <option value="PERCENTAGE">Percentage split (%)</option>
              <option value="EXACT">Exact amount split (₹)</option>
            </select>
          </div>
        </div>

        <fieldset className="space-y-2 border-0 p-0 m-0">
          <legend className="text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
            Split between
          </legend>
          <div className="flex flex-wrap gap-2">
            {members.map((member) => {
              const checked = participantIds.includes(member.id);
              return (
                <label
                  key={member.id}
                  className={`btn min-h-9 px-3 cursor-pointer ${checked ? 'btn--primary' : ''}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleParticipant(member.id)}
                    className="sr-only"
                  />
                  <span>{member.displayName}</span>
                </label>
              );
            })}
          </div>
          <p className={`field-helper ${errors.participantIds ? 'field-helper--error' : ''}`}>
            {errors.participantIds ?? ''}
          </p>
        </fieldset>

        {splitMethod !== 'EQUAL' && participantIds.length > 0 ? (
          <div className="space-y-2 border-t border-[var(--color-rule)] pt-3">
            <p className="text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
              {splitMethod === 'EXACT'
                ? 'Exact amount per member (₹)'
                : splitMethod === 'PERCENTAGE'
                  ? 'Percentage per member (%)'
                  : 'Share weight per member (e.g. 1, 2)'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {members
                .filter((m) => participantIds.includes(m.id))
                .map((member) => (
                  <div key={member.id} className="flex items-center justify-between gap-2">
                    <label htmlFor={`split-${member.id}`} className="text-[var(--text-sm)] truncate">
                      {member.displayName}
                    </label>
                    <input
                      id={`split-${member.id}`}
                      type="text"
                      inputMode="decimal"
                      value={splitValues[member.id] ?? ''}
                      onChange={(e) =>
                        setSplitValues((prev) => ({ ...prev, [member.id]: e.target.value }))
                      }
                      placeholder={splitMethod === 'UNEQUAL' ? '1' : '0'}
                      className="field-input w-28 font-mono-num"
                    />
                  </div>
                ))}
            </div>
            <p className={`field-helper ${errors.splitValues ? 'field-helper--error' : ''}`}>
              {errors.splitValues ?? ''}
            </p>
          </div>
        ) : null}

        {parsedPaise !== null && participantIds.length > 0 && splitMethod === 'EQUAL' ? (
          <div className="border-t border-[var(--color-rule)] pt-3 flex items-center justify-between text-[var(--text-sm)]">
            <span className="text-[var(--color-muted)]">Per person ({participantIds.length} members)</span>
            <span className="font-semibold font-mono-num">
              {formatInrFromPaise(equalShares[0] ?? 0)}
            </span>
          </div>
        ) : null}

        <div className="space-y-1">
          <label htmlFor="exp-notes" className="block text-[var(--text-xs)] font-medium text-[var(--color-ink-2)]">
            Notes (optional)
          </label>
          <textarea
            id="exp-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="Optional details or bill note"
            className="field-input py-2 min-h-[4.5rem]"
          />
        </div>

        <button
          type="submit"
          disabled={createMutation.isPending || members.length === 0 || isPreviewConceptEnabled}
          className="btn btn--primary w-full"
        >
          {createMutation.isPending ? <ButtonSpinner label="Saving expense..." /> : 'Save expense'}
        </button>
      </form>
    </div>
  );
}
