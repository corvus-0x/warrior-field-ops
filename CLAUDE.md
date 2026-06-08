# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status: planning stage — no application code yet

This repo currently holds **design specs and one implementation plan, but no source tree**. There is no `package.json`, no `app/`, no test runner — so `npm test` / `npm run build` / lint commands do **not** exist and will fail. Do not run them until the app is scaffolded.

The first build action is **Sprint 0 of the Foundation plan** (`docs/superpowers/plans/2026-06-08-foundation-and-auth.md`), which scaffolds Next.js into this repo. Every task in that plan is still open (`- [ ]`).

## Source of truth: the design docs

These three documents are authoritative. Read the relevant one before designing or building; do not re-derive requirements from memory.

- `docs/superpowers/specs/2026-06-07-warrior-field-ops-design.md` — base design. §4 roles/auth, §5 data model, §6 core flows, §7 API surface, §8 UI/Usability Charter, §9 stack. Ends with a **Decisions Log** of settled decisions and their drivers.
- `docs/superpowers/specs/2026-06-08-watering-weather-design.md` — Phase 1.5 watering/weather subsystem; *extends* the base, overrides nothing.
- `docs/superpowers/plans/2026-06-08-foundation-and-auth.md` — Milestone 1 of 5, executable sprint-by-sprint via TDD.

Each spec's **Decisions Log records choices the user already made, with the reason.** Treat them as settled — don't re-litigate. If implementation reveals a decision needs to change, surface it against the log rather than silently diverging.

`docs/Sprinkler docs/` holds the manufacturer chart PNGs/PDF that get transcribed into irrigation seed data (watering spec §4).

## How the work is executed

The plan declares `REQUIRED SUB-SKILL: superpowers:subagent-driven-development (or executing-plans)`. Work it sprint-by-sprint; each task is a TDD loop (failing test → minimal code → green → commit) and the app stays in a working, committed state after every sprint.

## Git workflow

Default branch is `main`; it stays releasable and green. Work happens on short-lived branches, one per sprint, merged via PR — never committed straight to `main`.

- **Branch:** `feat/sN-<slug>` per sprint (e.g. `feat/s0-skeleton`), or `fix/<slug>` / `chore/<slug>` / `docs/<slug>`.
- **Commits:** atomic, Conventional Commits style (`feat:`, `fix:`, `chore:`, `test:`, `ci:`, `docs:`) — one logical change each. The plan's per-task commit messages already follow this.
- **PR → CI → squash-merge:** open a PR that references its sprint issue (`Closes #N`); CI (`.github/workflows/ci.yml`) must be green; squash-merge to `main`.
- **Tag at milestones:** tag a SemVer release when a milestone merges (first code release `v0.1.0` when Foundation & Auth lands) and add a `CHANGELOG.md` entry under `[Unreleased]`.

The point is an unbroken traceability chain: **spec § → issue → branch → commits → PR → tag**, so any line of code traces back to the requirement that demanded it.

## Architecture invariants

These govern code across the whole codebase — the cross-cutting rules that aren't visible from any single file:

- **Multi-tenant from day one:** every table carries `orgId`; every query is scoped by the session's `orgId`, **never** by client-supplied org input. (Warrior is org #1; no multi-club features are built — the column is structural insurance.)
- **Thin handlers, fat services:** route handlers only `parse → authorize → call service → respond`. All business logic and **all role/permission checks** live in `lib/services/` — never enforced in the UI alone.
- **REST for domain mutations, not server actions:** domain writes go through `/api` route handlers (native-client insurance). Server actions are used *only* for the auth sign-in / invite forms, not for domain logic — keep that distinction.
- **Error envelope everywhere:** `{ "error": { "code", "message" } }`, via `lib/http.ts` (`ApiError`) + the `lib/route.ts` wrapper. Every input is Zod-validated (`lib/validate.ts`).
- **Lazy materialization, no cron:** scheduled tasks (base §6) and rainfall ingestion (watering §6.2) are generated/fetched on read, idempotently. There are **no background workers or cron jobs** — a second moving part that can fail silently is exactly the problem this app exists to remove.
- **Measurements are JSONB validated against a template:** completion logs store `measurements` as JSONB, validated at the API layer against the activity type's `measurement_template`. Watering is the **one deliberate bespoke exception** (interdependent fields + a server-computed travel speed).
- **Soft-delete with audit:** post-window log deletion is a soft-delete (`deletedAt/deletedBy/deletedReason`); the 15-minute self-undo is a hard delete. All active/history/ledger queries filter `deletedAt IS NULL`. (Chemical-application logs are legally-required records — deletions must leave a trace.)
- **Edge-split Auth.js v5:** `auth.config.ts` is edge-safe (callbacks only, no Prisma) and feeds `middleware.ts`; `auth.ts` adds the DB-backed Credentials provider (Node only). Session strategy is **JWT**, carrying `role` + `orgId` so middleware authorizes without a DB call.

## Intended workflow & environment (post-scaffold)

Commands below come from the Foundation plan and exist only after Sprint 0. This is a **Windows / PowerShell** environment — the plan's commands and these notes account for that.

| Command | Purpose |
|---|---|
| `npm run dev` | Next.js dev server at `http://localhost:3000` |
| `npm test` | Vitest (`vitest run`); single file: `npm test -- path/to/file.test.ts` |
| `npm run bootstrap` | Create the first-admin org + account from `BOOTSTRAP_ADMIN_*` env vars (idempotent) |
| `npm run release` | `prisma migrate deploy && bootstrap` — runs on deploy |

Non-obvious operational facts (these will bite if forgotten):

- **Docker Postgres must be running for *all* tests.** `vitest.setup.ts` wipes the DB before every test, so even pure-logic tests need `docker compose up -d` first.
- **bcryptjs, not bcrypt** — pure JS, avoids a native build on Windows.
- The **bootstrap CLI chain** (`scripts/bootstrap.ts` → `lib/services/bootstrap.ts`) uses **relative imports**, not the `@/` alias — `tsx` doesn't resolve the tsconfig path alias reliably.
- Scaffolding uses a temp-dir trick because `create-next-app` refuses to write over the existing `docs/` and `.gitignore` (plan Task 0.1).

## Roadmap (where any task sits)

M1 Foundation & Auth (planned) → M2 Domain & manager CRUD (assets, activity types, schedules + recurrence) → core loop (today / complete / log / history), shared to-dos, dynamic activity-type editor, PWA → **M6 Watering & Weather** (the Phase 1.5 spec). Phase 2 (field status, club read-only views) and Phase 3 (Capacitor app-store wrap + push) are deferred but the architecture supports them.
