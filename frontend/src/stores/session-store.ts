import { create } from 'zustand';
import type { RoomRole } from '@/shared/types/domain';

export type ThemeMode = 'light' | 'dark';

export interface ActiveSessionUser {
  readonly memberId: string;
  readonly displayName: string;
  readonly username: string;
  readonly role: RoomRole;
  readonly roomId: string;
  readonly roomName: string;
}

interface SessionState {
  readonly theme: ThemeMode;
  readonly isPreviewConceptEnabled: boolean;
  readonly sessionUser: ActiveSessionUser | null;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setPreviewConceptEnabled: (enabled: boolean) => void;
  setSessionUser: (user: ActiveSessionUser | null) => void;
  clearSession: (purgeCaches?: () => void) => void;
}

const initialTheme: ThemeMode =
  typeof window !== 'undefined' && window.localStorage.getItem('cohab-theme') === 'dark'
    ? 'dark'
    : 'light';

export const useSessionStore = create<SessionState>((set) => ({
  theme: initialTheme,
  isPreviewConceptEnabled: false,
  sessionUser: null,
  setTheme: (theme) => {
    if (typeof document !== 'undefined') {
      document.documentElement.setAttribute('data-theme', theme);
      window.localStorage.setItem('cohab-theme', theme);
    }
    set({ theme });
  },
  toggleTheme: () =>
    set((state) => {
      const next: ThemeMode = state.theme === 'light' ? 'dark' : 'light';
      if (typeof document !== 'undefined') {
        document.documentElement.setAttribute('data-theme', next);
        window.localStorage.setItem('cohab-theme', next);
      }
      return { theme: next };
    }),
  setPreviewConceptEnabled: (enabled) => set({ isPreviewConceptEnabled: enabled }),
  setSessionUser: (sessionUser) => set({ sessionUser }),
  clearSession: (purgeCaches) => {
    purgeCaches?.();
    set({ sessionUser: null });
  },
}));
