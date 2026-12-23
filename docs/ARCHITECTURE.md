# CampusPath architecture

## Overview
```
Browser (Preact SPA, static)
   │  supabase-js with the publishable key + user JWT
   ▼
Supabase
   ├─ Auth (email/password, email verification, password reset, TOTP MFA)
   ├─ PostgREST → Postgres tables protected by RLS
   └─ SECURITY DEFINER RPCs for privileged / multi-step operations
```

## Client
- `src/client/main.tsx`: router and app shell (sidebar on desktop, drawer and bottom navigation on mobile).
- `src/client/data.ts`: the only data layer. Pages call `api("/api/...")`; `data.ts` maps each route to Supabase calls. It never sends a trusted `user_id`: ownership is enforced by RLS (`user_id = auth.uid()`).
- `src/client/lib.ts`: stores, routing, offline queue and save-state indicator.
- `src/client/checker.ts`: admission compatibility checker that runs on published requirement rules.
- `src/client/pages/*`: screens.

## Security model
- Private tables (`profiles`, `shortlist`, `checklist_items`, `reminders`, `budget_*`, `saved_equipment`, `learning_progress`, `reports`) can be read and written only by their owner.
- Catalogue tables are publicly readable when `status = 'published'`. Writes require an authorised staff role, checked server-side.
- `user_roles` and `audit_log` cannot be written through the API. Catalogue writes are audited by trigger.
- Row versions (`version` column, `bump_version` trigger) let the client detect concurrent edits.
- Account deletion (`delete_my_account`) removes all of the caller's data through cascading foreign keys.

## Routes
Public: `/`, `/privacy`, `/terms`, `/help`.
Auth: `/login`, `/signup`, `/forgot`, `/reset`, `/verify`, `/verify-pending`.
App (signed in): `/app`, `/app/onboarding`, `/app/explore`, `/app/institutions/:slug`, `/app/courses/:slug`, `/app/programmes/:id`, `/app/shortlist`, `/app/requirements`, `/app/prep`, `/app/checklist`, `/app/roadmap`, `/app/tech`, `/app/budget`, `/app/life`, `/app/timeline`, `/app/settings`, `/app/help`.
Admin: `/control` is a separately maintained bundle, not included in this repository.
