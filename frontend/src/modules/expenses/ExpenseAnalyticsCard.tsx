import type { ExpenseRecord } from '@/shared/types/domain';
import { formatInrFromPaise } from '@/shared/utils/money';

const FILL_TONES = [
  'bg-[var(--color-sky-soft)]',
  'bg-[var(--color-peach-soft)]',
  'bg-[var(--color-mint-1)]',
  'bg-[var(--color-sand-soft)]',
] as const;

export function ExpenseAnalyticsCard({
  expenses,
}: {
  readonly expenses: readonly ExpenseRecord[];
}) {
  if (expenses.length === 0) {
    return null;
  }

  const totalPaise = expenses.reduce((sum, e) => sum + e.amountPaise, 0);
  const categoryTotals = new Map<string, number>();
  for (const exp of expenses) {
    categoryTotals.set(exp.category, (categoryTotals.get(exp.category) ?? 0) + exp.amountPaise);
  }

  const sortedCategories = Array.from(categoryTotals.entries())
    .map(([name, amountPaise]) => ({
      name,
      amountPaise,
      percent: totalPaise > 0 ? Math.round((amountPaise / totalPaise) * 100) : 0,
    }))
    .sort((a, b) => b.amountPaise - a.amountPaise)
    .slice(0, 4);

  const bars = expenses.slice(0, 7).reverse();
  const maxBar = Math.max(...bars.map((b) => b.amountPaise), 1);

  return (
    <section aria-labelledby="analytics-heading" className="surface-card p-5 space-y-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="analytics-heading" className="text-[var(--text-section)] font-semibold">
          Spending breakdown
        </h2>
        <span className="text-[var(--text-sm)] font-semibold font-mono-num text-[var(--color-ink)]">
          {formatInrFromPaise(totalPaise)}
        </span>
      </div>

      <div className="grid grid-cols-7 items-end gap-2 h-36 pt-6">
        {bars.map((item) => {
          const heightPct = Math.max(18, Math.round((item.amountPaise / maxBar) * 100));
          const isPeak = item.amountPaise === maxBar;
          return (
            <div key={item.id} className="flex flex-col items-center justify-end h-full gap-1.5 relative">
              {isPeak ? (
                <span className="absolute -top-6 px-2 py-0.5 rounded-[8px] cta-surface text-[10px] font-semibold font-mono-num whitespace-nowrap">
                  {formatInrFromPaise(item.amountPaise)}
                </span>
              ) : null}
              <div
                style={{ height: `${heightPct}%` }}
                className={`w-full max-w-[30px] rounded-[10px] ${
                  isPeak ? 'bg-[var(--color-accent)]' : 'bg-[var(--color-paper-3)]'
                }`}
                title={`${item.title}: ${formatInrFromPaise(item.amountPaise)}`}
              />
              <span className="text-[11px] text-[var(--color-muted)] truncate max-w-full">
                {item.occurredAt.slice(5)}
              </span>
            </div>
          );
        })}
      </div>

      <div className="space-y-2.5 pt-1">
        {sortedCategories.map((cat, idx) => {
          const fillTone = FILL_TONES[idx % FILL_TONES.length] ?? FILL_TONES[0];
          return (
            <div
              key={cat.name}
              className="relative overflow-hidden rounded-[14px] bg-[var(--color-paper-3)] h-11 flex items-center justify-between px-3.5"
            >
              <div
                style={{ width: `${Math.max(14, cat.percent)}%` }}
                className={`absolute inset-y-0 left-0 rounded-[14px] ${fillTone}`}
                aria-hidden="true"
              />
              <span className="relative z-10 text-[var(--text-sm)] font-medium text-[var(--color-ink)] truncate pr-3">
                {cat.name}
              </span>
              <span className="relative z-10 text-[var(--text-sm)] font-semibold font-mono-num text-[var(--color-ink)] shrink-0">
                {cat.percent}%
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
