# Warrior Field Ops — Design Document

**Date:** 2026-06-07
**Status:** Approved pending final user review
**Working name:** Warrior Field Ops (renaming later is trivial — it appears only in UI strings and the manifest)

---

## 1. Purpose

A mobile-first web app for the maintenance crew of the Warrior complex (private sports club). Replaces the whiteboard, group texts, and memory for:

- **Recurring field maintenance** — mowing, watering, chemical application, and any other recurring upkeep
- **Ad-hoc work** — a shared to-do list anyone can add to and complete
- **Records** — who did what, when, with what measurements

**Pain points it solves:** fields getting missed, no record of completed work, chaotic scheduling. All three share one cause (no system of record) and one fix (this app).

**Crew reality:** 6–15+ people, **mostly volunteers**, mixed ages including older users, personal phones (mixed iOS/Android), good connectivity across the property.

**Accountability posture (volunteer-aware):** logs exist for *coordination and turf records* ("has field 3 been watered?", "when was field 5 last sprayed?"), not performance management. No per-person dashboards, no metrics on people. History answers questions about the fields, not about the volunteers.

---

## 2. Platform Decision

**V1 is a mobile-first web app, installable as a PWA.** Native apps are deliberately deferred, not foreclosed.

Reasoning chain (each constraint came from requirements gathering):

| Constraint | Consequence |
|---|---|
| Mixed iOS/Android personal phones | Cross-platform required |
| No push notifications in v1 (open app → today's list) | Removes the #1 reason to go native |
| Good connectivity everywhere | No offline-first complexity; online-first app |
| Volunteers must adopt it | "Tap this link" beats app-store installs on personal phones |
| Solo developer, $10–50/mo budget | One codebase, one deploy |

**Future mobile paths (all remain open):**
1. **PWA** — ships in v1; add-to-home-screen, full screen, app icon
2. **Capacitor wrapper** — existing web UI in a chromeless native shell (no browser UI visible), shipped to both app stores; ~95% code reuse; also unlocks real push notifications
3. **React Native client** — true native UI against the same API; largest lift, likely unnecessary for a lists-and-forms app

**The rule that keeps these doors open:** all business logic lives behind the REST API, never inside web pages. Next.js server actions are not used for domain mutations; API route handlers + a `lib/` service layer are.

---

## 3. Scope

### V1 (build now)

1. **Recurring maintenance schedules** attached to assets of any type — fields ("Field 1: mow Mon/Thu"), irrigation zones, buildings, and equipment (e.g., mower service intervals) — that automatically generate daily task lists
2. **Today view + completion logging** with per-activity measurements and an optional free-text note
3. **Log corrections** — a volunteer can undo their own completion log within 15 minutes (reopens the task); managers/admin can delete any log
4. **Shared to-do list** — add, claim, complete
5. **Activity-type editor** — manager-facing template builder: define new activity types and their measurement fields without code changes (decided with cost acknowledged: dynamic form rendering + dynamic validation is v1's largest single feature)
6. **Auth with three roles** — admin, manager, user — via admin-created invite links
7. **History** — filterable log of completed work
8. **PWA installability**

### Explicitly NOT in v1 (deferred; architecture supports all)

- Field open/closed status + banner (Phase 2)
- Club-facing read-only schedule views (Phase 2)
- App store wrap + push notifications (Phase 3)
- Photos on logs
- Reports/analytics dashboards
- Assigning tasks to specific people (volunteers claim work; nobody is ordered)
- Personal/individual schedules — schedules belong to assets, not people
- Multi-club onboarding, billing, org management UI

### Roadmap

- **Phase 1 (v1):** maintenance core loop, as above
- **Phase 2:** visibility — field status broadcast, club read-only views
- **Phase 3:** Capacitor app-store wrap + push notifications
- **Beyond (only if earned):** broader "club operations" platform — bookings, events. The org-scoped, API-first foundation is the prerequisite, already in place.

---

## 4. Roles & Permissions

Three roles. Principle: **crew can do all the work; managers shape what the work is; the admin controls who is in the system.**

| Capability | Admin | Manager | User (crew) |
|---|:-:|:-:|:-:|
| View today's list, schedules, history | ✅ | ✅ | ✅ |
| Complete tasks + log measurements | ✅ | ✅ | ✅ |
| Add/claim/complete to-do items | ✅ | ✅ | ✅ |
| Undo **own** completion log within 15 minutes | ✅ | ✅ | ✅ |
| Delete any completion log | ✅ | ✅ | ❌ |
| Create/edit assets, activity types, schedules | ✅ | ✅ | ❌ |
| Dismiss overdue tasks (with reason) | ✅ | ✅ | ❌ |
| Invite users, assign roles, deactivate users | ✅ | ❌ | ❌ |

### Auth mechanism

- Email + password via **Auth.js** (credentials provider), session cookies
- **No self-signup.** Admin creates an account → gets an invite link → hands it to the crew member directly (text, etc.) → they set a password and land in the app
- Password reset = admin regenerates an invite link (no email-sending service in v1)
- Passwords hashed (bcrypt or argon2); sessions are standard Auth.js JWT/cookie sessions
- **First-admin bootstrap:** a seed step on first deploy creates the organization and the initial admin account (credentials supplied via environment variables) — otherwise no account could ever exist to create the others

---

## 5. Data Model

PostgreSQL via Prisma. **Every table carries `org_id`** — multi-club structural insurance. Warrior is organization #1. No multi-club features are built; the column simply exists from day one because retrofitting tenancy onto a live database is weeks of risky migration, while a column now is free.

```
organizations    id, name, timezone (Warrior = America/New_York, US Eastern — drives "today")
users            id, org_id, name, email, password_hash,
                 role (admin|manager|user), active, invite_token (nullable)
assets           id, org_id, name, type (field|irrigation_zone|building|equipment),
                 notes, active
activity_types   id, org_id, name, measurement_template (JSONB), active
schedules        id, org_id, asset_id, activity_type_id,
                 recurrence (JSONB — see below), active
tasks            id, org_id, type (scheduled|todo),
                 schedule_id (nullable), asset_id (nullable),
                 activity_type_id (nullable), title,
                 due_date, status (open|done|dismissed),
                 claimed_by (nullable), created_by,
                 dismissed_by/dismissed_at/dismissed_reason (nullable)
completion_logs  id, org_id, task_id, user_id, completed_at,
                 measurements (JSONB), note (nullable text),
                 deleted_at/deleted_by/deleted_reason (nullable — soft-delete audit)
```

Uniqueness rule: **one task per (schedule_id, due_date)** — makes lazy materialization idempotent under concurrent requests.

### Measurements as JSONB (deliberate decision)

Each activity type defines a `measurement_template`: an ordered list of fields, each with `key`, `label`, `kind` (number | text | select), `unit` (optional), `options` (for select), `required`. Completion logs store values as JSONB validated against the template at the API layer (Zod).

- ✅ Managers add new activity types ("Aerating", "Flower beds") without code changes
- ✅ One completion form renders any activity
- ⚠️ Cross-log reporting is slightly clumsier than typed columns — acceptable at this scale; Postgres queries JSONB natively

**Seeded activity types:**
- **Mowing** — height (number, inches), pattern (text, optional)
- **Watering** — duration (number, minutes), amount (number, gallons, optional)
- **Chemical Application** — product (text), rate (text), total applied (number), target/notes (text). Chemical application records are often legally required — this template is the compliance record.

### Recurrence (deliberate decision)

`schedules.recurrence` JSONB supports exactly two patterns in v1:

- `{ "kind": "weekly", "days": ["mon","thu"] }` — fires on those weekdays
- `{ "kind": "interval", "everyDays": 3, "anchorDate": "2026-06-08" }` — fires every N days counted from the anchor

Daily watering = weekly with all seven days. No cron expressions, no monthly rules, no end dates in v1.

---

## 6. Core Flows

### Task generation — lazy materialization (deliberate decision)

There is **no midnight cron job**. When any authenticated request asks for tasks of date D (normally "today" in the org's timezone), the service layer:

1. Finds active schedules whose recurrence matches D
2. Inserts missing task rows for (schedule, D) — idempotent via the uniqueness rule
3. Returns the day's tasks

Rationale: a cron generator is a second moving part that can fail silently — recreating the "things fall through the cracks" problem inside the tool meant to fix it. With lazy generation, if the server is up when someone opens the app, the list is correct.

### Day in the life

1. Volunteer opens app → **Today**: overdue section pinned on top, then today's tasks grouped by asset
2. Taps "Water — Field 3" → bottom sheet with that activity's measurement fields (prefilled from the last log for that asset+activity), optional note → **Done** → log written with their identity + timestamp; task turns green showing "done 6:14a · Mike"
3. Optional **"I've got this"** claim on any open task — coordination only (prevents two mowers heading to the same field), never an obligation; claimer can unclaim
4. Spots a problem → To-Dos tab → Add ("Bleacher rail loose — Field 2") → anyone later claims/completes it
5. Manager, weekly: ⋮ menu → edit schedules/assets; History tab → "when was field 5 last sprayed?"

### Log corrections

- For **15 minutes** after logging, the person who logged sees **Undo** on that task — undoing **hard-deletes** the log and reopens the task. It covers fat-fingered measurements and wrong-field taps within minutes of entry, before anyone relies on the record — so erasing it cleanly is correct.
- After the window: managers/admin can **delete** any log (which reopens its task); the volunteer just asks. A post-window delete is a **soft-delete** — the row is retained with `deleted_at/deleted_by/deleted_reason`, not removed. **Chemical-application logs are legally-required records (§5); a manager removing an established record must leave a trace, not make it disappear.** Soft-delete is applied uniformly to all log types (one trustworthy rule) and mirrors the dismissal-audit pattern already used on tasks. Active lists, History, and the water ledger all exclude soft-deleted logs (`deleted_at IS NULL`).
- No in-place editing of logs in v1 — corrections are delete-and-relog, which keeps the record trustworthy.

### Overdue policy

Scheduled tasks not completed on their due date remain visible in the **Overdue** section until **completed** or **dismissed by a manager with a reason** (dismissal records who/when/why). Nothing silently disappears.

---

## 7. API Surface

REST route handlers under `/api`. JSON in/out. This contract is what any future native client consumes.

```
POST   /api/auth/login              session login (Auth.js)
POST   /api/auth/accept-invite      set password from invite token

GET    /api/tasks?date=YYYY-MM-DD   day's tasks (triggers materialization)
POST   /api/tasks                   create ad-hoc to-do
POST   /api/tasks/:id/complete      body: measurements + optional note
POST   /api/tasks/:id/claim         claim / unclaim
POST   /api/tasks/:id/dismiss       manager+; body: reason

GET    /api/assets                  list        POST /api/assets        manager+
PATCH  /api/assets/:id              manager+
GET    /api/activity-types          list        POST /api/activity-types manager+
PATCH  /api/activity-types/:id      manager+
GET    /api/schedules               list        POST /api/schedules     manager+
PATCH  /api/schedules/:id           manager+
GET    /api/logs?assetId=&activityTypeId=&from=&to=    history
POST   /api/logs/:id/undo           own log, within 15 min; reopens task
DELETE /api/logs/:id                manager+; reopens task

GET    /api/users                   admin       POST /api/users         admin (returns invite link)
PATCH  /api/users/:id               admin (role, active, regenerate invite)
```

Conventions: Zod validation on every input (including measurement values against the activity's template); errors as `{ "error": { "code", "message" } }`; role checks in the service layer, not just the UI.

---

## 8. UI Design

### Structure — bottom tab navigation (user-selected, option A)

| Surface | Contents |
|---|---|
| ☀️ **Today** (default) | Overdue pinned on top; today's tasks grouped by asset |
| 🗓️ **Schedule** | The week's recurring plan; read for all, edit controls for manager+ |
| 📝 **To-Dos** | Shared list, prominent Add button |
| 📒 **History** | Completed logs; filter by asset / activity / date range |
| ⋮ menu (top right) | Settings: assets & activity types (manager+), users & roles (admin), account/logout |
| Completion sheet | Slides up over the list; measurement fields (scheduled tasks only — to-dos show just the optional note), big Done button |

### Usability Charter (binding rules — violating screens get redesigned)

1. **The tab bar never disappears.** Today is always one tap away from anywhere.
2. **Maximum navigation depth: 2.** Every screen is a tab root or one tap below it. Detail views are bottom sheets — closing one lands exactly where you were. There is no page 3.
3. **Nothing a volunteer needs daily lives in a menu.** The four tabs are the volunteer's entire world. The ⋮ menu holds only weekly-at-most manager/admin chores. Menu items are labeled with words.
4. **Built for outdoor use:** generous touch targets (≥48px), readable type, contrast that survives sunlight. **Tone: clean, modern, professional — not an oversized "simple mode" caricature.** The basics are effortless; the design is not condescending.
5. **Smart defaults do the typing.** Completion forms prefill from the last log for that asset+activity; date and identity are never typed. Most logs are glance → confirm → Done.
6. **Loud, obvious feedback.** Completion shows an unmissable confirmation; the task visibly turns green with who/when.
7. **Plain language.** "Water — Field 3," "Mark it done." No jargon.

### Acceptance test (written into v1 acceptance)

A brand-new volunteer — including a 70-year-old — completes **"open app → see what's due → log a watering"** with under one minute of instruction. The flower-bed test: completing an ad-hoc to-do is 2–3 taps, no typing. If a real user fails these, the UI gets fixed, not the user.

---

## 9. Stack & Deployment

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | One repo for UI + API; employable, well-documented |
| Styling | **Tailwind CSS** | Fast mobile-first iteration |
| Database | **PostgreSQL** | Boring, reliable, JSONB support |
| ORM | **Prisma** | Typed queries, migrations in git |
| Auth | **Auth.js** (credentials) | Owned auth — the "build, don't rent" choice (user-selected option A) |
| Validation | **Zod** | Shared schemas between API and forms |
| Hosting | **Railway** — one web service + one Postgres | User's existing platform; deploy on git push; ~$10–15/mo, inside the $10–50 budget |
| PWA | Web manifest + minimal service worker | Installability + app icon; app-shell caching only, **no offline data** |

**Ownership rationale (user-selected):** owning schema, API, and auth maximizes the portfolio story ("I designed and built the backend"), keeps handoff/sale clean (a repo + a standard Postgres database, no third-party entanglements), and costs ~a week of extra work versus renting auth.

### Architecture disciplines

- Business logic in `lib/` services; route handlers are thin (parse → authorize → call service → respond)
- No Next.js server actions for domain mutations — REST handlers only (native-client insurance)
- Every query scoped by `org_id` from the session — never from client input

---

## 10. Error Handling

- **API:** Zod-validated inputs; typed error envelope; 401/403 for auth/role failures; measurement payloads validated against the activity template (unknown keys rejected, required fields enforced)
- **Client:** form-level inline errors; toast for transient failures with retry; loading states on all mutations (no optimistic updates in v1 — simpler and honest)
- **Concurrency:** task completion is last-write-wins with a guard — completing an already-done task returns a friendly "already done by Mike at 6:14a" rather than double-logging
- **Sessions:** expired session → redirect to login, return to where you were after

---

## 11. Testing Strategy

Aimed at the things that can lie silently:

- **Unit (Vitest):** recurrence matching (weekly + interval patterns, timezone edges around midnight), materialization idempotency, measurement validation against templates, permission checks per role
- **Integration:** API route tests against a test database for the core loop (login → today → complete → log exists → history shows it)
- **E2E (later, light):** one Playwright smoke of the core loop on a phone-sized viewport
- **Manual acceptance:** the one-minute volunteer test with a real crew member before calling v1 done

---

## 12. Decisions Log (who decided, when)

| Decision | Choice | Driver |
|---|---|---|
| Platform | Web/PWA first; native deferred not foreclosed | User constraints chain (§2) |
| Stack | Own it: Next.js + Postgres + Prisma + Auth.js on Railway | User: ownership, portfolio, clean handoff |
| Roles | 3 tiers (admin/manager/user), built in v1 | User: "might as well build that now" |
| Personal schedules | None — schedules belong to assets | User: volunteers; no personal scheduling |
| Accountability | Coordination + records, not surveillance | User: volunteer crew |
| Log detail | Measurements per activity + optional note | User (notes confirmed later) |
| Log deletion | Soft-delete with audit fields; 15-min undo stays a hard-delete | Chemical-application logs are legally-required records |
| Photos on logs | Out of v1 | User declined |
| Notifications | None in v1; open app → today | User |
| Offline | None — online-first | Good coverage everywhere |
| Navigation | Bottom tabs (option A) + ⋮ menu for manager/admin chores | User-selected |
| Field status banner | Phase 2 | User's v1 line |
| Activity-type editor | Build in v1, cost acknowledged | User chose over hardcoded templates at review gate |
| Log corrections | 15-min self-undo; manager delete; no in-place edits | User-selected at review gate |
| Timezone | America/New_York (US Eastern) | User-confirmed |
| Scheduled maintenance scope | All asset types incl. buildings & equipment | User-selected at review gate |
| Multi-club | Structure only (org_id everywhere); no features | User: don't get ahead; future option preserved |

---

*Next step after user review: invoke the writing-plans skill to produce the implementation plan.*
