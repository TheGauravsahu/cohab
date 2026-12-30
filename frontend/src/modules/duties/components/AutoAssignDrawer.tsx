import { CalendarDays, ChevronDown, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ButtonSpinner, ErrorBanner, PageLoader } from '@/shared/components/StateFeedback';
import type { DutyTemplateItem } from '@/shared/types/domain';

function getLocalMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

interface AutoAssignDrawerProps {
  readonly templates: readonly DutyTemplateItem[];
  readonly isLoading: boolean;
  readonly error?: unknown;
  readonly isPending: boolean;
  readonly onRetry: () => void;
  readonly onClose: () => void;
  readonly onConfirm: (templateKey: string, month: string) => void;
}

export function AutoAssignDrawer({
  templates,
  isLoading,
  error,
  isPending,
  onRetry,
  onClose,
  onConfirm,
}: AutoAssignDrawerProps) {
  const [templateKey, setTemplateKey] = useState(templates[0]?.key ?? '');
  const [month, setMonth] = useState(getLocalMonth);
  const selectedTemplate = templates.find((template) => template.key === templateKey);

  useEffect(() => {
    if (!templates.some((template) => template.key === templateKey)) {
      setTemplateKey(templates[0]?.key ?? '');
    }
  }, [templateKey, templates]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isPending) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPending, onClose]);

  return createPortal(
    <div
      className="dialog-backdrop fixed inset-0 z-[var(--z-modal)] flex items-end justify-center bg-black/45 backdrop-blur-xs"
      onClick={() => {
        if (!isPending) {
          onClose();
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="auto-assign-title"
        className="drawer-panel surface-card w-full max-w-2xl rounded-t-[var(--radius-card)] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-5 max-h-[85vh] overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-[var(--color-rule)]" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 id="auto-assign-title" className="text-[var(--text-section)] font-semibold">
              Auto-assign duties
            </h2>
            <p className="text-[var(--text-xs)] text-[var(--color-muted)]">
              Spread one task across active roommates for the selected month.
            </p>
          </div>
          <button
            type="button"
            disabled={isPending}
            onClick={onClose}
            aria-label="Close auto-assign drawer"
            className="icon-circle-btn size-9 shrink-0"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        {error !== undefined ? (
          <ErrorBanner error={error} onRetry={onRetry} />
        ) : isLoading ? (
          <PageLoader label="Loading duty tasks..." />
        ) : (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (selectedTemplate && month) {
                onConfirm(selectedTemplate.key, month);
              }
            }}
          >
            {templates.length === 0 ? (
              <p className="text-[var(--text-sm)] text-[var(--color-muted)]">
                No duty tasks are available yet.
              </p>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label htmlFor="auto-assign-task" className="block text-[var(--text-xs)] font-semibold">
                    Task
                  </label>
                  <div className="relative">
                    <select
                      id="auto-assign-task"
                      value={templateKey}
                      onChange={(event) => setTemplateKey(event.target.value)}
                      className="field-input field-input--pill appearance-none"
                      required
                    >
                      {templates.map((template) => (
                        <option key={template.key} value={template.key}>
                          {template.title}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="size-4 text-[var(--color-muted)] absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auto-assign-month" className="block text-[var(--text-xs)] font-semibold">
                    Month
                  </label>
                  <div className="relative">
                    <CalendarDays
                      className="size-4 text-[var(--color-muted)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      id="auto-assign-month"
                      type="month"
                      min={getLocalMonth()}
                      value={month}
                      onChange={(event) => setMonth(event.target.value)}
                      className="field-input field-input--pill field-input--with-icon"
                      required
                    />
                  </div>
                </div>
              </>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button type="button" disabled={isPending} onClick={onClose} className="btn">
                Cancel
              </button>
              <button
                type="submit"
                disabled={!selectedTemplate || !month || isPending || templates.length === 0}
                className="btn btn--primary"
              >
                {isPending ? (
                  <ButtonSpinner label="Assigning..." />
                ) : (
                  <>
                    <Sparkles className="size-4" aria-hidden="true" />
                    <span>Assign month</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>,
    document.body,
  );
}
