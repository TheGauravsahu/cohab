import { Loader2 } from 'lucide-react';
import { BrandLogo } from '@/shared/components/BrandLogo';

export function SplashScreen({ label = 'Loading your room...' }: { readonly label?: string }) {
  return (
    <div
      className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-[var(--color-paper)] text-[var(--color-ink)] px-6"
      role="status"
      aria-live="polite"
    >
      <BrandLogo size={64} />
      <div className="flex items-center gap-2 text-[var(--text-sm)] text-[var(--color-muted)]">
        <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <span>{label}</span>
      </div>
    </div>
  );
}
