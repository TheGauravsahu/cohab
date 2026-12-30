import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Check, Delete, StickyNote } from 'lucide-react';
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
import { triggerHaptic } from '@/shared/utils/haptics';
import { formatInrFromPaise, parseRupeesToPaise, splitEquallyPaise } from '@/shared/utils/money';

const KEYPAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'BACK'] as const;

const QuickExpenseSchema = z.object({
  amountText: z.string().trim().refine((val) => parseRupeesToPaise(val) !== null, {
    message: 'Enter an amount in rupees (for example 480 or 100.50).',
  }),
  paidById: z.string().min(1, 'Select who paid.'),
  note: z.string().trim().max(120, 'Keep notes under 120 characters.'),
});

interface ConfirmationReceipt {
  readonly amountPaise: number;
  readonly payerName: string;
  readonly note: string;
  readonly perPersonPaise: number;
  readonly splitCount: number;
}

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

  const [amountText, setAmountText] = useState('');
  const [paidById, setPaidById] = useState('');
  const [note, setNote] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ConfirmationReceipt | null>(null);

  useEffect(() => {
    if (members.length > 0 && (!paidById || !members.some((m) => m.id === paidById))) {
      setPaidById(members[0]!.id);
    }
  }, [members, paidById]);

  useEffect(() => {
    if (!receipt) {
      return;
    }
    const timer = window.setTimeout(() => {
      void navigate({ to: '/expenses' });
    }, 1350);
    return () => window.clearTimeout(timer);
  }, [navigate, receipt]);

  const parsedPaise = useMemo(() => parseRupeesToPaise(amountText), [amountText]);
  const participantIds = useMemo(() => members.map((m) => m.id), [members]);

  const equalShares = useMemo(() => {
    if (parsedPaise === null || participantIds.length === 0) {
      return [];
    }
    return splitEquallyPaise(parsedPaise, participantIds.length);
  }, [parsedPaise, participantIds.length]);

  const selectedPayer = members.find((m) => m.id === paidById);

  const createMutation = useMutation({
    mutationFn: createExpense,
    onSuccess: (_result, variables) => {
      triggerHaptic('success');
      void queryClient.invalidateQueries({ queryKey: ['expenses-overview'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['room-overview'] });
      const perPerson = splitEquallyPaise(
        variables.amountPaise,
        Math.max(1, variables.participantIds.length),
      )[0] ?? variables.amountPaise;
      setReceipt({
        amountPaise: variables.amountPaise,
        payerName: selectedPayer?.displayName ?? 'Roommate',
        note: variables.notes ?? variables.title,
        perPersonPaise: perPerson,
        splitCount: variables.participantIds.length,
      });
    },
    onError: (err) => {
      toast.error(toUserFacingError(err).message);
    },
  });

  const handleKeypadPress = (key: (typeof KEYPAD_KEYS)[number]) => {
    triggerHaptic('light');
    setAmountError(null);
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

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    createMutation.reset();

    const parsed = QuickExpenseSchema.safeParse({
      amountText,
      paidById,
      note,
    });

    if (!parsed.success) {
      setAmountError(parsed.error.issues[0]?.message ?? 'Check amount and try again.');
      return;
    }

    const amountPaise = parseRupeesToPaise(parsed.data.amountText);
    if (amountPaise === null || participantIds.length === 0) {
      setAmountError('Add an amount to split with your room.');
      return;
    }

    setAmountError(null);
    const trimmedNote = parsed.data.note.trim();
    const expenseTitle = trimmedNote.length >= 2 ? trimmedNote : 'Shared room expense';

    createMutation.mutate({
      title: expenseTitle,
      amountPaise,
      categoryName: 'Milk and groceries',
      paidByMemberId: parsed.data.paidById,
      participantIds,
      splitMethod: 'EQUAL',
      occurredAt: new Date().toISOString().slice(0, 10),
      notes: trimmedNote || undefined,
      idempotencyKey: crypto.randomUUID(),
    });
  };

  return (
    <>
      {receipt ? (
        <div
          className="gpay-confirm-overlay"
          role="status"
          aria-live="polite"
          aria-label="Expense saved confirmation"
        >
          <div className="w-full max-w-sm text-center space-y-6">
            <div className="mx-auto gpay-check-stage">
              <span className="gpay-check-ring" aria-hidden="true" />
              <div className="gpay-check-circle">
                <svg
                  className="size-8"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path className="gpay-check-path" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[2.25rem] font-bold font-mono-num tracking-[-0.03em] text-[var(--color-ink)]">
                {formatInrFromPaise(receipt.amountPaise)}
              </p>
              <p className="text-[var(--text-md)] font-semibold text-[var(--color-ink)]">
                Paid by {receipt.payerName}
              </p>
              <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
                {receipt.note}
              </p>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-paper-3)] px-3.5 py-1.5 text-[var(--text-xs)] font-medium text-[var(--color-ink-2)] font-mono-num">
                <Check className="size-3.5 text-[var(--color-green)]" aria-hidden="true" />
                <span>
                  {formatInrFromPaise(receipt.perPersonPaise)} each across {receipt.splitCount} roommates
                </span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => void navigate({ to: '/expenses' })}
              className="btn btn--primary px-8"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}

      <div className="mx-auto max-w-md space-y-5">
        <header className="text-center space-y-1.5">
          <h1 className="mx-auto text-[var(--text-xl)] font-semibold">Add expense</h1>
         
        </header>

        {overviewQuery.isLoading ? <LoadingSkeleton rows={3} /> : null}

        {overviewQuery.isError ? (
          <ErrorBanner error={overviewQuery.error} onRetry={() => void overviewQuery.refetch()} />
        ) : null}

        {createMutation.isError ? <ErrorBanner error={createMutation.error} /> : null}

        {members.length > 0 ? (
          <form onSubmit={handleSubmit} noValidate className="surface-card p-5 space-y-5">
            <div className="flex items-center justify-center gap-3 overflow-x-auto no-scrollbar py-1">
              {members.map((member, index) => {
                const isSelected = member.id === paidById;
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setPaidById(member.id);
                    }}
                    className="flex flex-col items-center gap-1.5 bg-transparent border-0 p-1 cursor-pointer tap-press shrink-0"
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

            <div className="text-center space-y-3">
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
                  onChange={(e) => {
                    setAmountError(null);
                    setAmountText(e.target.value);
                  }}
                  placeholder="0"
                  aria-required="true"
                  aria-invalid={Boolean(amountError)}
                  style={{ width: `${Math.max(2, amountText.length + 0.4)}ch` }}
                  className="amount-hero-input"
                />
              </div>

              <div className="mx-auto max-w-[16.5rem]">
                <label htmlFor="exp-note" className="sr-only">
                  Add a note
                </label>
                <div className="relative flex items-center">
                  <StickyNote
                    className="pointer-events-none size-3.5 text-[var(--color-muted)] absolute left-3.5"
                    aria-hidden="true"
                  />
                  <input
                    id="exp-note"
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add a note"
                    maxLength={120}
                    className="w-full min-h-[38px] rounded-full border border-[var(--color-rule)] bg-[var(--color-paper-3)] pl-9 pr-4 py-1.5 text-center text-[var(--text-xs)] font-medium text-[var(--color-ink)] placeholder:text-[var(--color-muted)] focus:outline-none focus:border-[var(--color-focus)]"
                  />
                </div>
              </div>

              {amountError ? (
                <p className="field-helper field-helper--error">{amountError}</p>
              ) : parsedPaise !== null && participantIds.length > 0 ? (
                <p className="text-[var(--text-xs)] text-[var(--color-muted)] font-mono-num">
                  {formatInrFromPaise(equalShares[0] ?? 0)} per person among {participantIds.length}{' '}
                  {participantIds.length === 1 ? 'roommate' : 'roommates'}
                </p>
              ) : (
                <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
                  Split equally across {participantIds.length}{' '}
                  {participantIds.length === 1 ? 'roommate' : 'roommates'}
                </p>
              )}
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

            <button
              type="submit"
              disabled={createMutation.isPending}
              className="btn btn--primary w-full min-h-[50px]"
            >
              {createMutation.isPending ? (
                <ButtonSpinner label="Saving..." />
              ) : parsedPaise !== null ? (
                `Save ${formatInrFromPaise(parsedPaise)}`
              ) : (
                'Save expense'
              )}
            </button>
          </form>
        ) : null}
      </div>
    </>
  );
}
