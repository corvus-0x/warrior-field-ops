# Warrior Field Ops

[![CI](https://github.com/corvus-0x/warrior-field-ops/actions/workflows/ci.yml/badge.svg)](https://github.com/corvus-0x/warrior-field-ops/actions/workflows/ci.yml)

A mobile-first web app (installable PWA) that replaces the whiteboard, group texts, and memory the volunteer maintenance crew of the **Warrior sports complex** relies on — recurring mowing / watering / chemical schedules, a shared to-do list, and an honest record of who did what, when, and with what measurements.

> **Status:** early development. The product is fully specified; **Milestone 1 — Foundation & Auth** is the current build. See [Design & decisions](#design--decisions) and the [roadmap](#roadmap).

## Why it exists

Fields get missed, completed work leaves no record, and scheduling lives in someone's head. Those three problems share one cause — no system of record — and one fix. The crew is 6–15+ mostly-volunteer members on their own phones (mixed iOS/Android, some older users), so the usability bar is unforgiving: a brand-new volunteer should open the app, see what's due, and log a watering in **under a minute, with no training**.

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js (App Router) + TypeScript |
| Styling | Tailwind CSS |
| Database | PostgreSQL + Prisma |
| Auth | Auth.js v5 (credentials, JWT sessions) |
| Validation | Zod |
| Tests | Vitest |
| CI / CD | GitHub Actions → Railway |

## Architecture at a glance

A few deliberate decisions (full rationale in the specs):

- **API-first.** All domain logic lives behind a REST API in `lib/services/`; route handlers stay thin (`parse → authorize → call service → respond`). A native client (Capacitor / React Native) stays a future option, not a rewrite.
- **Multi-tenant from row one.** Every table carries `orgId` and every query is scoped by the session — structural insurance against a painful future migration, even with a single club onboarded.
- **No silent background jobs.** Daily task lists and rainfall history are generated lazily on read, not by a cron that can fail quietly — the very failure mode the app exists to eliminate.
- **Records, not surveillance.** Logs answer questions about the *fields* ("when was field 5 last sprayed?"), never about the volunteers.

## Design & decisions

Built spec-first. The design — including a decisions log with the rationale behind every major choice — lives in:

- [`docs/superpowers/specs/`](docs/superpowers/specs/) — the field-ops design and the watering / weather subsystem
- [`docs/superpowers/plans/`](docs/superpowers/plans/) — the Milestone 1 implementation plan
- [`CLAUDE.md`](CLAUDE.md) — architecture invariants and conventions
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — how work flows in (branch → PR → CI → merge)

## Roadmap

1. **Foundation & Auth** — deployable app, login, roles, invite links *(in progress)*
2. Domain & manager CRUD — assets, activity types, schedules + recurrence
3. Core loop — today view, completion logging, history
4. Shared to-dos + dynamic activity-type editor
5. PWA install
6. Watering & weather — irrigation reverse-lookup + rainfall ledger

Deferred by design: field-status broadcast and club read-only views (Phase 2); app-store wrap + push notifications (Phase 3).

## Development

> The app is being scaffolded as part of Milestone 1; the commands below come online with it.

```bash
docker compose up -d     # Postgres — required for the test suite
npm install
npm run dev              # http://localhost:3000
npm test                 # Vitest
```

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for the full workflow and [`CLAUDE.md`](CLAUDE.md) for architecture notes.

---

*Solo-built as a portfolio project, run with team conventions: spec-first design, decision records, TDD, CI-gated PRs, and automated review.*
