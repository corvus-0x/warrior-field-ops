# Contributing

Warrior Field Ops is currently a solo project, but it's run with team conventions so its history stays clean and every change traces back to a requirement. These rules are **enforced** by branch protection on `main` and CI — not optional decoration.

For *what the project is* and *how the code is structured*, see [`CLAUDE.md`](./CLAUDE.md) and the design docs under [`docs/superpowers/`](./docs/superpowers/). This file covers *how work flows in*.

## The flow

```
spec § → issue → branch → commits → PR (CI-gated) → squash-merge → tag
```

Every change rides this chain, so any line of code traces back to the requirement that demanded it.

## Branches

`main` is protected and always releasable — it rejects direct pushes, force-pushes, and deletion. Never commit to it directly. Work happens on short-lived branches off `main`:

| Prefix | For |
|---|---|
| `feat/sN-<slug>` | a sprint (e.g. `feat/s0-skeleton`) |
| `fix/<slug>` | a bug fix |
| `chore/` · `docs/` · `ci/` `<slug>` | tooling, docs, pipeline |

## Commits

Atomic, in [Conventional Commits](https://www.conventionalcommits.org/) form — one logical change per commit.

```
type(scope): imperative subject, lower-case, no trailing period

Optional body explaining *why* the change exists — the diff already shows
*what*. Wrap at ~72 characters.
```

- **Types:** `feat`, `fix`, `docs`, `chore`, `test`, `ci`, `refactor`.
- **Subject:** imperative mood ("add", not "added"/"adds"), ≤ ~50 characters.
- **Atomic:** if the subject needs an "and", it's probably two commits.

## Pull requests

- One PR per sprint, or per self-contained unit of work.
- Open it against `main`; the [PR template](./.github/pull_request_template.md) prompts for the linked issue and the Definition of Done.
- Reference the issue it completes: `Closes #N`.
- **CI (`test`) must be green** — it's a required check, and the branch must be up to date with `main`.
- Tick the Definition of Done: tests pass, `tsc --noEmit` clean, lint clean, the linked issue's acceptance criteria met, `CHANGELOG.md` updated if the change is user-facing.
- **Squash-merge** to `main` — one clean commit per unit of work.
- CodeRabbit reviews automatically; read its feedback and judge it on merit. It's advisory, not a blocking gate.

## Releases

- [Semantic Versioning](https://semver.org/).
- Tag a release when a **milestone** merges — the first code release is `v0.1.0` when Foundation & Auth (Milestone 1) lands.
- Keep [`CHANGELOG.md`](./CHANGELOG.md) current: add entries under `[Unreleased]` as you go; on release, move them under the new version heading.

## Local development

Once the app is scaffolded (Foundation plan, Sprint 0), tests require a running Postgres (`docker compose up -d`) because the test harness wipes the database before each test. See [`CLAUDE.md`](./CLAUDE.md) for the full environment and architecture notes.
