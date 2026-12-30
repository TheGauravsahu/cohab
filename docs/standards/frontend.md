# Frontend & PWA Standards

## Design & UX Philosophy

Build a fast, calm, mobile-first interface tailored to roommates checking balances or chores on phones:
- **Clarity over decoration:** Avoid generic AI dashboard clutter, excessive gradients, random colors, or overcrowded cards.
- **Minimal friction:** Logging a shared expense or completing today's duty must take as few taps as possible.
- **Design tokens:** Centralize colors, typography, spacing, border radius, shadows, breakpoints, motion durations, and interactive states.
- **Accessibility:** Use semantic HTML, sufficient contrast, keyboard navigation, and touch-friendly tap targets.

---

## Component & State Architecture

- **Small, composable components:** Separate presentation from business/use-case logic. Never import server-only modules into client code.
- **No fake UI:** Never add placeholder buttons or non-functional controls.
- **State Discipline:**
  - **Server state:** TanStack Query (or equivalent server-cache layer) with disciplined query invalidation.
  - **Local UI state:** React component state.
  - **Shared client state:** Zustand only when genuinely shared across screens (never duplicate server cache in global stores).
  - **URL state:** Validated search params for filters/tabs/dates.
  - **Forms:** Schema-backed form validation (Zod).
- **Avoid redundant `useEffect`:** Prefer derived values during render over synchronized state copies.

---

## Required Screen States

Every data-driven screen must explicitly handle:
- Loading state (skeletons/indicators)
- Empty state (clear next action)
- Error state (user-friendly message + retry)
- Success feedback
- Offline state (clear banner/status indicator)
- Permission-denied state
- Disabled / submitting state

---

## PWA & Offline Rules

- Provide an installable Web App Manifest, custom icons, splash screen, safe-area padding, and service worker with offline fallback.
- Support intentional offline caching (recent schedules & expenses) and queued offline expense drafts with duplicate-submission protection on reconnect.
- **Never** treat financial settlements or duty swaps as confirmed offline—require server validation.
- **Clear user-specific cached data** on logout or account switch.
