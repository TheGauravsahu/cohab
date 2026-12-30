import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Delete } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { z } from 'zod';
import { createExpense } from '@/modules/expenses/api';
import { fetchRoomOverview } from '@/modules/rooms/api';
import { toUserFacingError } from '@/shared/api/error-mapper';
import { AvatarCircle } from '@/shared/components/AvatarBadge';
import {
  ButtonSpinner,
  ErrorBanner,
  LoadingSkeleton,
} from '@/shared/components/StateFeedback';
import type { SplitMethod } from '@/shared/types/domain';
import { formatInrFromPaise, parseRupeesToPaise, splitEquallyPaise } from '@/shared/utils/money';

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

const SPLIT_OPTIONS: readonly { readonly id: SplitMethod; readonly label: string }[] = [
  { id: 'EQUAL', label: 'Equal split' },
  { id: 'UNEQUAL', label: 'Unequal shares' },
  { id: 'PERCENTAGE', label: 'Percentage (%)' },
  { id: 'EXACT', label: 'Exact amount (₹)' },
];

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'] as const;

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

  const overviewQuery = useQuery({
    queryKey: ['room-overview'],
    queryFn: fetchRoomOverview,
    retry: false,
  });

  const members = useMemo(
    () => overviewQuery.data?.members.filter((m) => m.isActive) ?? [],
    [overviewQuery.data],
  );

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

  const selectedPayer = members.find((m) => m.id === paidById);

  const handleKeypadPress = (key: (typeof KEYPAD_KEYS)[number]) => {
    if (key === 'BACK') {
      setAmountText((prev) => (prev.length <= 1 ? '' : prev.slice(0, -1)));
      return;
    }
    if (key === '.') {
      setAmountText((prev) => {
        if (prev.includes('.')) {
          return prev;
        }
        return prev.length === 0 ? '0.' : `${prev}.`;
      });
      return;
    }
    setAmountText((prev) => {
      if (prev === '0') {
        return key;
      }
      const dotIdx = prev.indexOf('.');
      if (dotIdx !== -1 && prev.length - dotIdx > 2) {
        return prev;
      }
      if (prev.length >= 8) {
        return prev;
      }
      return `${prev}${key}`;
    });
  };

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
    <div className="mx-auto max-w-lg space-y-5">
      <header className="text-center space-y-1">
        <h1 className="mx-auto text-[var(--text-xl)] font-semibold">Add expense</h1>
      </header>

      {overviewQuery.isLoading ? <LoadingSkeleton rows={3} /> : null}

      {overviewQuery.isError ? (
        <ErrorBanner error={overviewQuery.error} onRetry={() => void overviewQuery.refetch()} />
      ) : null}

      {createMutation.isError ? <ErrorBanner error={createMutation.error} /> : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {members.length > 0 ? (
          <section aria-label="Select who paid" className="surface-card p-5 space-y-4">
            <div className="flex items-center justify-center gap-3 overflow-x-auto no-scrollbar py-1">
              {members.map((member, index) => {
                const isSelected = member.id === paidById;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setPaidById(member.id)}
                    className="flex flex-col items-center gap-1.5 bg-transparent border-0 p-1 cursor-pointer"
                    aria-pressed={isSelected}
                  >
                    <AvatarCircle
                      name={member.displayName}
                      index={index}
                      size={isSelected ? 'lg' : 'md'}
                      selected={isSelected}
                    />
                    <span
                      className={`text-[11px] ${
                        isSelected
                          ? 'font-semibold text-[var(--color-ink)]'
                          : 'text-[var(--color-muted)]'
                      }`}
                    >
                      {member.displayName}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="text-center space-y-1">
              <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                {selectedPayer ? `Paid by @${selectedPayer.username}` : 'Select payer'}
              </p>
              <div className="inline-flex items-baseline justify-center">
                <span className="text-[2.25rem] font-bold font-mono-num text-[var(--color-muted)] mr-0.5">
                  ₹
                </span>
                <input
                  id="exp-amount"
                  type="text"
                  inputMode="decimal"
                  aria-label="Amount in rupees"
                  value={amountText}
                  onChange={(e) => setAmountText(e.target.value)}
                  placeholder="0"
                  aria-required="true"
                  aria-invalid={Boolean(errors.amountText)}
                  style={{ width: `${Math.max(2, amountText.length + 0.4)}ch` }}
                  className="amount-hero-input"
                />
              </div>
              {errors.amountText ? (
                <p className="field-helper field-helper--error">{errors.amountText}</p>
              ) : parsedPaise !== null && participantIds.length > 0 && splitMethod === 'EQUAL' ? (
                <p className="text-[var(--text-xs)] text-[var(--color-muted)] font-mono-num">
                  {formatInrFromPaise(equalShares[0] ?? 0)} per person ({participantIds.length} roommates)
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1" role="group" aria-label="Amount keypad">
              {KEYPAD_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleKeypadPress(key)}
                  className="keypad-key"
                  aria-label={key === 'BACK' ? 'Backspace' : key}
                >
                  {key === 'BACK' ? <Delete className="size-5" aria-hidden="true" /> : key}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        <section className="surface-card p-5 space-y-4">
          <div className="space-y-1">
            <label htmlFor="exp-title" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Expense title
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

          <div className="space-y-2">
            <span className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Category
            </span>
            <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
              {CATEGORIES.map((cat) => {
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`btn btn--compact ${active ? 'btn--primary' : ''}`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <fieldset className="space-y-2 border-0 p-0 m-0">
            <legend className="text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Split between
            </legend>
            <div className="flex flex-wrap gap-2">
              {members.map((member) => {
                const checked = participantIds.includes(member.id);
                return (
                  <label
                    key={member.id}
                    className={`btn btn--compact cursor-pointer ${checked ? 'btn--primary' : ''}`}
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

          <fieldset className="space-y-2 border-0 p-0 m-0">
            <legend className="text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Split method
            </legend>
            <div className="space-y-2">
              {SPLIT_OPTIONS.map((opt) => {
                const active = splitMethod === opt.id;
                return (
                  <label
                    key={opt.id}
                    className={`list-card px-4 py-3 flex items-center justify-between cursor-pointer ${
                      active ? 'border-[var(--color-accent)]' : ''
                    }`}
                  >
                    <span className="text-[var(--text-sm)] font-medium text-[var(--color-ink)]">
                      {opt.label}
                    </span>
                    <input
                      type="radio"
                      name="splitMethod"
                      value={opt.id}
                      checked={active}
                      onChange={() => setSplitMethod(opt.id)}
                      className="accent-[var(--color-accent)] size-4"
                    />
                  </label>
                );
              })}
            </div>
          </fieldset>

          {splitMethod !== 'EQUAL' && participantIds.length > 0 ? (
            <div className="space-y-2 pt-1">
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

          <div className="space-y-1">
            <label htmlFor="exp-notes" className="block text-[var(--text-xs)] font-semibold text-[var(--color-ink-2)]">
              Notes (optional)
            </label>
            <input
              id="exp-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional bill note"
              className="field-input"
            />
          </div>
        </section>

        <button
          type="submit"
          disabled={createMutation.isPending || members.length === 0}
          className="btn btn--primary w-full h-[52px]"
        >
          {createMutation.isPending ? <ButtonSpinner label="Saving expense..." /> : 'Save expense'}
        </button>
      </form>
    </div>
  );
}
