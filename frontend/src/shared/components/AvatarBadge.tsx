import { Check } from 'lucide-react';

const AVATAR_TONES = [
  'bg-[var(--color-mint-1)] text-[var(--color-mint-ink)]',
  'bg-[var(--color-peach-soft)] text-[var(--color-ink)]',
  'bg-[var(--color-sky-soft)] text-[var(--color-ink)]',
  'bg-[var(--color-sand-soft)] text-[var(--color-ink)]',
] as const;

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'RM';
}

export function AvatarCircle({
  name,
  index = 0,
  size = 'md',
  selected = false,
}: {
  readonly name: string;
  readonly index?: number;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly selected?: boolean;
}) {
  const toneClass = AVATAR_TONES[index % AVATAR_TONES.length] ?? AVATAR_TONES[0];
  const sizeClass =
    size === 'lg'
      ? 'size-14 text-[var(--text-md)]'
      : size === 'sm'
        ? 'size-9 text-[var(--text-xs)]'
        : 'size-11 text-[var(--text-sm)]';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-display font-semibold ${sizeClass} ${toneClass} ${
        selected ? 'ring-2 ring-[var(--color-accent)] ring-offset-2 ring-offset-[var(--color-paper-2)]' : ''
      }`}
    >
      {getInitials(name)}
      {selected ? (
        <span className="absolute -bottom-0.5 -right-0.5 size-4 rounded-full bg-[var(--color-accent)] text-[var(--color-accent-ink)] inline-flex items-center justify-center">
          <Check className="size-2.5" aria-hidden="true" />
        </span>
      ) : null}
    </span>
  );
}
