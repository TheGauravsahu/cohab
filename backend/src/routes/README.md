# Routes Layer (Pending Framework Selection)

Routes are kept intentionally thin: they handle transport parsing, auth/session checks, validation, and delegate directly to `src/modules/*` application services.

Planned route groups once the web framework is finalized:
- `auth/` — Room Head registration, Member login, logout
- `dashboard/` — Member home & Room Head KPI overview
- `expenses/` — Expense feed, quick-add, filters, monthly reports
- `settlements/` — Balances, simplified settlement suggestions, recording payments, monthly closing
- `duties/` — Today's duties, rotation setup, swap requests, unavailability
- `calendar/` — Daily, weekly, monthly, yearly, and agenda views
- `members/` — Member directory, onboarding, password resets, departure
- `settings/` — Room settings, categories, holiday region/state
