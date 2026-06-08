# Foundation & Auth — Implementation Plan (v1 Milestone 1 of 5)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up a deployable Next.js + Postgres app where an admin can log in, roles are enforced in the service layer, and admins invite users via links — the foundation every later milestone builds on.

**Architecture:** Next.js (App Router) with thin route handlers that parse → authorize → call a service → respond. All business logic lives in `lib/services/`. Postgres via Prisma, every row carrying `orgId`. Auth.js v5 with a Credentials provider and a **JWT** session strategy, so middleware can authorize on the edge without a DB call. Errors always return the envelope `{ "error": { "code", "message" } }`.

**Tech Stack:** Next.js 15+ · TypeScript · Tailwind CSS · PostgreSQL · Prisma · Auth.js v5 (`next-auth`) · Zod · bcryptjs (pure-JS, no native build on Windows) · Vitest · Railway (deploy).

**Source spec:** `docs/superpowers/specs/2026-06-07-warrior-field-ops-design.md` (§4 Roles & Auth, §5 Data Model, §9 Architecture disciplines, §10 Error Handling).

---

## How this plan is structured (agile)

This milestone is broken into **sprints**. Each sprint is a small, self-contained increment you can complete and walk away from:

- **Sprint Goal** — a user story; what works when the sprint is done.
- **Acceptance criteria** — observable outcomes that prove the goal.
- **Tasks** — each a tight TDD loop: write a failing test → watch it fail → minimal code → watch it pass → commit. Every task is ~5–15 minutes.
- **Definition of Done (DoD)** — the bar for calling the sprint finished: all its tests green, code committed, and the acceptance criteria demonstrably met.

Take them one at a time. Stop after any sprint; the app is always in a working, committed state.

**Global Definition of Done (applies to every task):** the new test passes, the whole suite still passes (`npm test`), and the change is committed.

### Prerequisites (one-time, before Sprint 0)

- Node.js 20+ and npm.
- Docker Desktop (for local Postgres).
- A Railway account (only needed at Sprint 6).

---

## Sprint 0 — Walking Skeleton

**Sprint Goal:** *As a developer, I have a running, tested Next.js + TypeScript + Tailwind app committed to git, with a health endpoint I can hit.*

**Acceptance criteria:**
- `npm run dev` serves a page at `http://localhost:3000`.
- `npm test` runs and passes.
- `GET /api/health` returns `{ "ok": true }`.

### Task 0.1: Scaffold the Next.js app into the existing repo

**Files:**
- Create: the Next.js project files at the repo root (`app/`, `package.json`, `tsconfig.json`, `tailwind.config.ts`, etc.)

The repo already contains `docs/` and `.gitignore`, which `create-next-app` refuses to scaffold over — so generate into a temp folder and move the files in.

- [ ] **Step 1: Scaffold into a temp directory** (PowerShell, from repo root)

```powershell
npx create-next-app@latest .next-scaffold --ts --tailwind --eslint --app --no-src-dir --import-alias "@/*" --use-npm --skip-install --yes
```

- [ ] **Step 2: Move generated files into the repo root, then delete the temp folder**

```powershell
Get-ChildItem -Path .next-scaffold -Force | Where-Object { $_.Name -ne '.git' } | Move-Item -Destination . -Force
Remove-Item .next-scaffold -Recurse -Force
```

(The scaffold's richer `.gitignore` — which ignores `node_modules`, `.next`, `.env*` — overwrites the minimal existing one. Good.)

- [ ] **Step 3: Install dependencies**

```powershell
npm install
```

- [ ] **Step 4: Verify the dev server boots**

Run: `npm run dev`
Expected: "Ready" / server listening on `http://localhost:3000`. Stop it with Ctrl+C.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "chore: scaffold Next.js app (TS, Tailwind, App Router)"
```

### Task 0.2: Add Vitest

**Files:**
- Create: `vitest.config.ts`
- Modify: `package.json` (scripts)
- Create: `lib/__tests__/smoke.test.ts`

- [ ] **Step 1: Install Vitest**

```powershell
npm install -D vitest
```

- [ ] **Step 2: Write the config**

Create `vitest.config.ts`:

```typescript
import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
```

- [ ] **Step 3: Add the test script**

In `package.json`, add to `"scripts"`:

```json
"test": "vitest run",
"test:watch": "vitest"
```

- [ ] **Step 4: Write a smoke test**

Create `lib/__tests__/smoke.test.ts`:

```typescript
import { describe, it, expect } from "vitest";

describe("test harness", () => {
  it("runs", () => {
    expect(1 + 1).toBe(2);
  });
});
```

- [ ] **Step 5: Run it**

Run: `npm test`
Expected: PASS (1 test).

- [ ] **Step 6: Commit**

```powershell
git add -A
git commit -m "chore: add Vitest test harness"
```

### Task 0.3: Health endpoint (first TDD loop)

**Files:**
- Test: `app/api/health/route.test.ts`
- Create: `app/api/health/route.ts`

- [ ] **Step 1: Write the failing test**

Create `app/api/health/route.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { GET } from "./route";

describe("GET /api/health", () => {
  it("returns ok:true", async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- app/api/health`
Expected: FAIL — cannot import `GET` from `./route` (file doesn't exist).

- [ ] **Step 3: Implement the route**

Create `app/api/health/route.ts`:

```typescript
import { NextResponse } from "next/server";

export function GET() {
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- app/api/health`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: add /api/health endpoint"
```

**DoD:** dev server boots, `npm test` green, `/api/health` returns `{ ok: true }`.

---

## Sprint 1 — Persistence (Postgres + Prisma + org/user model)

**Sprint Goal:** *As the system, organizations and users persist in Postgres via Prisma, every row carrying `orgId`, and I can prove it round-trips in a test.*

**Acceptance criteria:**
- A local Postgres runs via Docker.
- `prisma migrate` creates `organizations` and `users` tables.
- An integration test creates an org + user and reads them back.

### Task 1.1: Local Postgres via Docker Compose

**Files:**
- Create: `docker-compose.yml`
- Create: `.env`
- Create: `.env.example`

- [ ] **Step 1: Write the compose file**

Create `docker-compose.yml`:

```yaml
services:
  db:
    image: postgres:16
    restart: unless-stopped
    environment:
      POSTGRES_USER: warrior
      POSTGRES_PASSWORD: warrior
      POSTGRES_DB: warrior
    ports:
      - "5432:5432"
    volumes:
      - warrior_pgdata:/var/lib/postgresql/data

volumes:
  warrior_pgdata:
```

- [ ] **Step 2: Create env files**

Create `.env`:

```
DATABASE_URL="postgresql://warrior:warrior@localhost:5432/warrior?schema=public"
```

Create `.env.example` (committed; documents required vars without secrets):

```
DATABASE_URL="postgresql://warrior:warrior@localhost:5432/warrior?schema=public"
```

- [ ] **Step 3: Start the database**

Run: `docker compose up -d`
Expected: container `db` is `Up`. Verify: `docker compose ps`.

- [ ] **Step 4: Commit** (`.env` is gitignored; `.env.example` and compose are not)

```powershell
git add -A
git commit -m "chore: local Postgres via Docker Compose"
```

### Task 1.2: Install and initialize Prisma

**Files:**
- Create: `prisma/schema.prisma`
- Create: `lib/db.ts`

- [ ] **Step 1: Install Prisma**

```powershell
npm install -D prisma
npm install @prisma/client
```

- [ ] **Step 2: Write the schema (datasource + generator + models)**

Create `prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role {
  admin
  manager
  user
}

model Organization {
  id        String   @id @default(cuid())
  name      String
  timezone  String   @default("America/New_York")
  latitude  Float?
  longitude Float?
  users     User[]
  createdAt DateTime @default(now())

  @@map("organizations")
}

model User {
  id           String   @id @default(cuid())
  orgId        String
  org          Organization @relation(fields: [orgId], references: [id])
  name         String
  email        String
  passwordHash String?
  role         Role     @default(user)
  active       Boolean  @default(false)
  inviteToken  String?  @unique
  createdAt    DateTime @default(now())

  @@unique([orgId, email])
  @@map("users")
}
```

- [ ] **Step 3: Create the Prisma client singleton**

Create `lib/db.ts`:

```typescript
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

- [ ] **Step 4: Create the migration**

Run: `npx prisma migrate dev --name init`
Expected: a migration is created under `prisma/migrations/`, applied to the DB, and the client is generated.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: Prisma schema for organizations and users"
```

### Task 1.3: Test database + reset helper

**Files:**
- Create: `.env.test`
- Create: `vitest.setup.ts`
- Modify: `vitest.config.ts`
- Modify: `package.json`

Integration tests need an isolated database that gets wiped between tests.

- [ ] **Step 1: Create the test env file**

Create `.env.test`:

```
DATABASE_URL="postgresql://warrior:warrior@localhost:5432/warrior_test?schema=public"
```

- [ ] **Step 2: Create the test DB and apply migrations**

Run (PowerShell):

```powershell
npm install -D dotenv dotenv-cli
docker compose exec db psql -U warrior -d warrior -c "CREATE DATABASE warrior_test;"
npx dotenv -e .env.test -- prisma migrate deploy
```

(`dotenv` is imported by `vitest.config.ts`; `dotenv-cli` provides the `dotenv` command used above to run Prisma against the test DB.)

- [ ] **Step 3: Write the reset helper / setup**

Create `vitest.setup.ts`:

```typescript
import { beforeEach, afterAll } from "vitest";
import { prisma } from "@/lib/db";

beforeEach(async () => {
  // Order matters: child rows before parents.
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();
});

afterAll(async () => {
  await prisma.$disconnect();
});
```

> **Note:** this reset runs before *every* test, which couples even pure-logic tests (password, http, validate) to Postgres being up. That's an accepted v1 simplification — just remember `docker compose up -d` must be running before `npm test`.

- [ ] **Step 4: Wire the setup + test env into Vitest**

Replace `vitest.config.ts` with:

```typescript
import { defineConfig } from "vitest/config";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.test" });

export default defineConfig({
  test: {
    environment: "node",
    globals: true,
    setupFiles: ["./vitest.setup.ts"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
});
```

Add to `package.json` scripts:

```json
"db:test:setup": "dotenv -e .env.test -- prisma migrate deploy"
```

- [ ] **Step 5: Verify the existing suite still passes against this config**

Run: `npm test`
Expected: PASS (Sprint 0 tests still green; DB now wiped before each test).

- [ ] **Step 6: Commit**

```powershell
git add -A
git commit -m "test: isolated test database with per-test reset"
```

### Task 1.4: Prove the model round-trips

**Files:**
- Test: `lib/__tests__/db.test.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/db.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";

describe("organizations + users persistence", () => {
  it("creates an org and a user scoped to it, with correct defaults", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    const user = await prisma.user.create({
      data: { orgId: org.id, name: "Tess", email: "tess@example.com" },
    });

    const found = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(found.orgId).toBe(org.id);
    expect(found.role).toBe("user");      // default
    expect(found.active).toBe(false);     // default — inactive until invite accepted
    expect(org.timezone).toBe("America/New_York"); // default
  });

  it("enforces unique email within an org", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    await prisma.user.create({ data: { orgId: org.id, name: "A", email: "dup@example.com" } });
    await expect(
      prisma.user.create({ data: { orgId: org.id, name: "B", email: "dup@example.com" } }),
    ).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run it to confirm it passes** (the model already exists from Task 1.2)

Run: `npm test -- lib/__tests__/db.test.ts`
Expected: PASS — this test verifies the schema/defaults are correct. If it fails, the schema is wrong; fix `schema.prisma` and re-migrate.

- [ ] **Step 3: Commit**

```powershell
git add -A
git commit -m "test: organizations + users persistence and defaults"
```

**DoD:** Docker Postgres runs, migrations applied to dev and test DBs, model round-trip + unique-email tests green.

---

## Sprint 2 — House Conventions (error envelope, validation, thin handlers)

**Sprint Goal:** *As a developer, I have the project's standard request pipeline — a typed error envelope, a Zod body-parser that rejects bad input as 400, and a route wrapper that turns thrown errors into the envelope — all reusable and tested.*

**Acceptance criteria:**
- `ApiError` carries a status, code, and message.
- A route wrapped with the helper returns `{ "error": { "code", "message" } }` and the right status when a service throws.
- Invalid JSON / schema-mismatched bodies become a 400 `INVALID_INPUT`.

### Task 2.1: Error envelope + ApiError

**Files:**
- Test: `lib/__tests__/http.test.ts`
- Create: `lib/http.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/http.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { ApiError, errorBody } from "@/lib/http";

describe("error envelope", () => {
  it("ApiError carries status, code, message", () => {
    const e = new ApiError(403, "FORBIDDEN", "nope");
    expect(e.status).toBe(403);
    expect(e.code).toBe("FORBIDDEN");
    expect(e.message).toBe("nope");
  });

  it("errorBody shapes the envelope", () => {
    expect(errorBody("X", "y")).toEqual({ error: { code: "X", message: "y" } });
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/http.test.ts`
Expected: FAIL — `@/lib/http` not found.

- [ ] **Step 3: Implement**

Create `lib/http.ts`:

```typescript
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function errorBody(code: string, message: string) {
  return { error: { code, message } };
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/http.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: ApiError + error envelope helper"
```

### Task 2.2: Route wrapper that catches errors into the envelope

**Files:**
- Test: `lib/__tests__/route.test.ts`
- Create: `lib/route.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/route.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { route } from "@/lib/route";
import { ApiError } from "@/lib/http";

describe("route wrapper", () => {
  it("passes through a successful response", async () => {
    const handler = route(async () => Response.json({ ok: true }));
    const res = await handler(new Request("http://test/"));
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ ok: true });
  });

  it("turns an ApiError into the envelope with its status", async () => {
    const handler = route(async () => {
      throw new ApiError(403, "FORBIDDEN", "nope");
    });
    const res = await handler(new Request("http://test/"));
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: { code: "FORBIDDEN", message: "nope" } });
  });

  it("turns an unexpected error into a 500 envelope", async () => {
    const handler = route(async () => {
      throw new Error("boom");
    });
    const res = await handler(new Request("http://test/"));
    expect(res.status).toBe(500);
    await expect(res.json()).resolves.toEqual({ error: { code: "INTERNAL", message: "Something went wrong" } });
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/route.test.ts`
Expected: FAIL — `@/lib/route` not found.

- [ ] **Step 3: Implement**

Create `lib/route.ts`:

```typescript
import { NextResponse } from "next/server";
import { ApiError, errorBody } from "@/lib/http";

type Handler = (req: Request, ctx: { params?: Record<string, string> }) => Promise<Response>;

export function route(handler: Handler): Handler {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof ApiError) {
        return NextResponse.json(errorBody(e.code, e.message), { status: e.status });
      }
      console.error(e);
      return NextResponse.json(errorBody("INTERNAL", "Something went wrong"), { status: 500 });
    }
  };
}
```

> **If the wrapper or route tests error while importing `next/server` under Vitest** (rare on Node 20+, which has a global `Response`), replace every `NextResponse.json(x, { status })` with `Response.json(x, { status })` — identical behavior, and it drops the `next/server` import. This applies anywhere the plan uses `NextResponse`.

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/route.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: route wrapper mapping errors to the envelope"
```

### Task 2.3: Zod body parser

**Files:**
- Test: `lib/__tests__/validate.test.ts`
- Create: `lib/validate.ts`

- [ ] **Step 1: Install Zod**

```powershell
npm install zod
```

- [ ] **Step 2: Write the failing test**

Create `lib/__tests__/validate.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { z } from "zod";
import { parseBody } from "@/lib/validate";
import { ApiError } from "@/lib/http";

const schema = z.object({ name: z.string().min(1) });

function req(body: unknown) {
  return new Request("http://test/", { method: "POST", body: JSON.stringify(body) });
}

describe("parseBody", () => {
  it("returns typed data for a valid body", async () => {
    await expect(parseBody(schema, req({ name: "Tess" }))).resolves.toEqual({ name: "Tess" });
  });

  it("throws 400 INVALID_INPUT for a schema mismatch", async () => {
    await expect(parseBody(schema, req({ name: "" }))).rejects.toMatchObject({
      status: 400,
      code: "INVALID_INPUT",
    });
  });

  it("throws 400 INVALID_INPUT for non-JSON", async () => {
    const bad = new Request("http://test/", { method: "POST", body: "not json" });
    await expect(parseBody(schema, bad)).rejects.toBeInstanceOf(ApiError);
  });
});
```

- [ ] **Step 3: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/validate.test.ts`
Expected: FAIL — `@/lib/validate` not found.

- [ ] **Step 4: Implement**

Create `lib/validate.ts`:

```typescript
import { z } from "zod";
import { ApiError } from "@/lib/http";

export async function parseBody<T>(schema: z.ZodSchema<T>, req: Request): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, "INVALID_INPUT", "Request body must be valid JSON");
  }
  const result = schema.safeParse(json);
  if (!result.success) {
    const message = result.error.issues.map((i) => i.message).join("; ");
    throw new ApiError(400, "INVALID_INPUT", message || "Invalid input");
  }
  return result.data;
}
```

- [ ] **Step 5: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/validate.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add -A
git commit -m "feat: Zod body parser returning 400 envelope on bad input"
```

**DoD:** error envelope, route wrapper, and Zod parser all implemented and green; these are the reusable spine every later endpoint uses.

---

## Sprint 3 — Authentication & First-Admin Bootstrap

**Sprint Goal:** *As an admin, a bootstrap account exists on first run, and I can log in with email + password; unauthenticated visitors are redirected to the login page.*

**Acceptance criteria:**
- Running the bootstrap creates exactly one org + one admin, idempotently.
- `verifyCredentials` returns the user for correct credentials and `null` otherwise (wrong password, inactive, unknown).
- Visiting `/` while signed out redirects to `/login`; after signing in, `/` shows the user's email and role.

### Task 3.1: Password hashing

**Files:**
- Test: `lib/__tests__/password.test.ts`
- Create: `lib/password.ts`

- [ ] **Step 1: Install bcryptjs** (pure JS — no native build, important on Windows)

```powershell
npm install bcryptjs
npm install -D @types/bcryptjs
```

- [ ] **Step 2: Write the failing test**

Create `lib/__tests__/password.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { hashPassword, verifyPassword } from "@/lib/password";

describe("password hashing", () => {
  it("hashes differently from plaintext and verifies correctly", async () => {
    const hash = await hashPassword("s3cret-pass");
    expect(hash).not.toBe("s3cret-pass");
    expect(await verifyPassword("s3cret-pass", hash)).toBe(true);
    expect(await verifyPassword("wrong", hash)).toBe(false);
  });
});
```

- [ ] **Step 3: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/password.test.ts`
Expected: FAIL — `@/lib/password` not found.

- [ ] **Step 4: Implement**

Create `lib/password.ts`:

```typescript
import bcrypt from "bcryptjs";

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
```

- [ ] **Step 5: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/password.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```powershell
git add -A
git commit -m "feat: password hashing with bcryptjs"
```

### Task 3.2: Bootstrap admin service

**Files:**
- Test: `lib/__tests__/bootstrap.test.ts`
- Create: `lib/services/bootstrap.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/bootstrap.test.ts`:

```typescript
import { describe, it, expect, beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { bootstrapAdmin } from "@/lib/services/bootstrap";
import { verifyPassword } from "@/lib/password";

describe("bootstrapAdmin", () => {
  beforeEach(() => {
    process.env.BOOTSTRAP_ADMIN_EMAIL = "admin@warrior.test";
    process.env.BOOTSTRAP_ADMIN_PASSWORD = "changeme123";
    process.env.BOOTSTRAP_ADMIN_NAME = "Boss";
  });

  it("creates exactly one org and admin, idempotently", async () => {
    await bootstrapAdmin();
    await bootstrapAdmin(); // second run must be a no-op

    const orgs = await prisma.organization.findMany();
    const admins = await prisma.user.findMany({ where: { role: "admin" } });
    expect(orgs).toHaveLength(1);
    expect(admins).toHaveLength(1);
    expect(admins[0].active).toBe(true);
    expect(await verifyPassword("changeme123", admins[0].passwordHash!)).toBe(true);
  });

  it("throws when required env vars are missing", async () => {
    delete process.env.BOOTSTRAP_ADMIN_EMAIL;
    await expect(bootstrapAdmin()).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/bootstrap.test.ts`
Expected: FAIL — `@/lib/services/bootstrap` not found.

- [ ] **Step 3: Implement**

Create `lib/services/bootstrap.ts`. **Note the relative imports:** this service is the one reached by a plain `tsx` CLI run (Task 3.5, and the production release step), so it imports its `lib/` siblings via **relative paths** rather than the `@/` alias. Relative paths resolve identically under Next.js, Vitest, `tsx`, and Node — no dependence on tsconfig path-alias resolution, which `tsx` does not handle reliably.

```typescript
import { prisma } from "../db";
import { hashPassword } from "../password";

export async function bootstrapAdmin() {
  const email = process.env.BOOTSTRAP_ADMIN_EMAIL;
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_ADMIN_NAME ?? "Admin";
  if (!email || !password) {
    throw new Error("BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be set");
  }

  const existingAdmin = await prisma.user.findFirst({ where: { role: "admin" } });
  if (existingAdmin) return existingAdmin;

  const org =
    (await prisma.organization.findFirst()) ??
    (await prisma.organization.create({ data: { name: "Warrior" } }));

  return prisma.user.create({
    data: {
      orgId: org.id,
      name,
      email,
      role: "admin",
      active: true,
      passwordHash: await hashPassword(password),
    },
  });
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/bootstrap.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: idempotent first-admin bootstrap"
```

### Task 3.3: Credential verification service

**Files:**
- Test: `lib/__tests__/auth-service.test.ts`
- Create: `lib/services/auth.ts`

This service holds the login logic so it is unit-testable independently of the Auth.js runtime.

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/auth-service.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import { verifyCredentials } from "@/lib/services/auth";

async function seedUser(over: { active?: boolean; password?: string } = {}) {
  const org = await prisma.organization.create({ data: { name: "Warrior" } });
  return prisma.user.create({
    data: {
      orgId: org.id,
      name: "Tess",
      email: "tess@warrior.test",
      active: over.active ?? true,
      passwordHash: await hashPassword(over.password ?? "good-pass"),
    },
  });
}

describe("verifyCredentials", () => {
  it("returns the user for correct credentials", async () => {
    await seedUser();
    const result = await verifyCredentials("tess@warrior.test", "good-pass");
    expect(result).toMatchObject({ email: "tess@warrior.test", role: "user" });
  });

  it("returns null for a wrong password", async () => {
    await seedUser();
    expect(await verifyCredentials("tess@warrior.test", "nope")).toBeNull();
  });

  it("returns null for an inactive user", async () => {
    await seedUser({ active: false });
    expect(await verifyCredentials("tess@warrior.test", "good-pass")).toBeNull();
  });

  it("returns null for an unknown email", async () => {
    expect(await verifyCredentials("ghost@warrior.test", "x")).toBeNull();
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/auth-service.test.ts`
Expected: FAIL — `@/lib/services/auth` not found.

- [ ] **Step 3: Implement**

Create `lib/services/auth.ts`:

```typescript
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";

export async function verifyCredentials(email: string, password: string) {
  const user = await prisma.user.findFirst({ where: { email } });
  if (!user || !user.active || !user.passwordHash) return null;
  if (!(await verifyPassword(password, user.passwordHash))) return null;
  return { id: user.id, email: user.email, name: user.name, role: user.role, orgId: user.orgId };
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/auth-service.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: verifyCredentials login service"
```

### Task 3.4: Wire Auth.js v5

**Files:**
- Create: `auth.ts` (repo root)
- Create: `types/next-auth.d.ts`
- Create: `app/api/auth/[...nextauth]/route.ts`
- Modify: `.env` and `.env.example` (AUTH_SECRET)
- Modify: `tsconfig.json` (ensure `baseUrl`)

This is wiring, verified by a successful type-check/build (the `verifyCredentials` logic is already covered by Task 3.3).

- [ ] **Step 1: Install Auth.js v5 and generate a secret**

```powershell
npm install next-auth@beta
npx auth secret
```

(`npx auth secret` appends `AUTH_SECRET` to `.env`. If Auth.js v5 has reached a stable major in your registry, `npm install next-auth` is equivalent.) Add a placeholder line `AUTH_SECRET=""` to `.env.example`.

- [ ] **Step 2: Ensure the path alias resolves for CLI tools**

In `tsconfig.json` `compilerOptions`, confirm both are present (add `baseUrl` if missing):

```json
"baseUrl": ".",
"paths": { "@/*": ["./*"] }
```

- [ ] **Step 3: Create the type augmentation**

Create `types/next-auth.d.ts`:

```typescript
import type { DefaultSession } from "next-auth";
import type { Role } from "@prisma/client";

declare module "next-auth" {
  interface Session {
    user: { id: string; role: Role; orgId: string } & DefaultSession["user"];
  }
  interface User {
    role: Role;
    orgId: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    uid: string;
    role: Role;
    orgId: string;
  }
}
```

- [ ] **Step 4: Create the split Auth.js config (edge-safe base + full config)**

Middleware runs on the Edge runtime, which **cannot** load Prisma. So the DB-touching provider must NOT be in the file middleware imports. Split into two files.

Create `auth.config.ts` at the repo root — edge-safe: callbacks only, no DB import:

```typescript
import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [], // the DB-backed Credentials provider is added in auth.ts (Node only)
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.uid = user.id as string;
        token.role = user.role;
        token.orgId = user.orgId;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.uid;
      session.user.role = token.role;
      session.user.orgId = token.orgId;
      return session;
    },
    authorized({ auth, request }) {
      const isLoggedIn = !!auth?.user;
      const { pathname } = request.nextUrl;
      const isPublic = pathname.startsWith("/login") || pathname.startsWith("/invite");
      return isPublic ? true : isLoggedIn; // false ⇒ Auth.js redirects to pages.signIn
    },
  },
} satisfies NextAuthConfig;
```

Create `auth.ts` at the repo root — full config (Node): spreads the base and adds the Credentials provider:

```typescript
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { z } from "zod";
import { authConfig } from "@/auth.config";
import { verifyCredentials } from "@/lib/services/auth";

const credsSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

export const { auth, handlers, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: async (raw) => {
        const parsed = credsSchema.safeParse(raw);
        if (!parsed.success) return null;
        return await verifyCredentials(parsed.data.email, parsed.data.password);
      },
    }),
  ],
});
```

- [ ] **Step 5: Create the API route handler**

Create `app/api/auth/[...nextauth]/route.ts`:

```typescript
import { handlers } from "@/auth";

export const { GET, POST } = handlers;
```

- [ ] **Step 6: Type-check the wiring**

Run: `npx tsc --noEmit`
Expected: no type errors (the augmentation makes `token.role`, `session.user.orgId`, etc. valid).

- [ ] **Step 7: Commit**

```powershell
git add -A
git commit -m "feat: Auth.js v5 credentials provider with role/orgId in session"
```

### Task 3.5: Login page, protected home, middleware, and a bootstrap CLI

**Files:**
- Create: `scripts/bootstrap.ts`
- Modify: `package.json` (scripts)
- Create: `app/login/page.tsx`
- Replace: `app/page.tsx`
- Create: `middleware.ts`

- [ ] **Step 1: Add a runnable bootstrap CLI**

```powershell
npm install -D tsx
npm install -D dotenv-cli
```

Create `scripts/bootstrap.ts` (relative import — keeps the whole CLI chain alias-free, see Task 3.2):

```typescript
import { bootstrapAdmin } from "../lib/services/bootstrap";

bootstrapAdmin()
  .then((u) => {
    console.log(`Bootstrap admin ready: ${u.email}`);
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
```

Add to `package.json` scripts:

```json
"bootstrap": "dotenv -e .env -- tsx scripts/bootstrap.ts"
```

Add bootstrap vars to `.env` (real values) and `.env.example` (placeholders):

```
BOOTSTRAP_ADMIN_EMAIL="you@warrior.test"
BOOTSTRAP_ADMIN_PASSWORD="change-me-now"
BOOTSTRAP_ADMIN_NAME="Tyler"
```

- [ ] **Step 2: Create the login page**

Create `app/login/page.tsx`:

```tsx
import { signIn } from "@/auth";

export default function LoginPage() {
  return (
    <main className="mx-auto mt-24 max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-semibold">Warrior — Sign in</h1>
      <form
        action={async (formData) => {
          "use server";
          await signIn("credentials", {
            email: formData.get("email"),
            password: formData.get("password"),
            redirectTo: "/",
          });
        }}
        className="space-y-4"
      >
        <label className="block">
          <span className="text-sm">Email</span>
          <input name="email" type="email" required className="mt-1 w-full rounded border p-2" />
        </label>
        <label className="block">
          <span className="text-sm">Password</span>
          <input name="password" type="password" required className="mt-1 w-full rounded border p-2" />
        </label>
        <button type="submit" className="w-full rounded bg-black p-2 text-white">Sign in</button>
      </form>
    </main>
  );
}
```

- [ ] **Step 3: Replace the home page with a protected one**

Replace `app/page.tsx` with:

```tsx
import { auth } from "@/auth";

export default async function Home() {
  const session = await auth();
  return (
    <main className="mx-auto mt-24 max-w-sm p-6">
      <h1 className="text-2xl font-semibold">Warrior Field Ops</h1>
      <p className="mt-4">
        Signed in as <strong>{session?.user?.email}</strong> ({session?.user?.role})
      </p>
    </main>
  );
}
```

- [ ] **Step 4: Add middleware (edge-safe) that redirects unauthenticated users**

Create `middleware.ts` — built from the edge-safe `authConfig` only, so no Prisma reaches the Edge runtime. The redirect logic lives in the `authorized` callback (Task 3.4); returning `false` there makes Auth.js redirect to `pages.signIn` (`/login`):

```typescript
import NextAuth from "next-auth";
import { authConfig } from "@/auth.config";

export const { auth: middleware } = NextAuth(authConfig);

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
```

- [ ] **Step 5: Manual acceptance test** — this also **proves the bootstrap CLI runs** locally, before Sprint 6's deploy depends on the very same script. If `npm run bootstrap` prints `Bootstrap admin ready: …`, the release step will work too.

```powershell
npm run bootstrap
npm run dev
```

Then in a browser:
1. Visit `http://localhost:3000/` → you are redirected to `/login`.
2. Sign in with your `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`.
3. You land on `/` showing your email and `admin`.

Expected: all three succeed.

- [ ] **Step 6: Commit**

```powershell
git add -A
git commit -m "feat: login page, protected home, auth middleware, bootstrap CLI"
```

**DoD:** bootstrap is idempotent and tested; `verifyCredentials` covered for all four cases; manual login flow works end-to-end; unauthenticated access redirects to `/login`.

---

## Sprint 4 — Roles & Service-Layer Authorization

**Sprint Goal:** *As the system, I enforce role permissions and org-scoping in the service layer — not just the UI — so a user can never reach a manager/admin action or another org's data by calling the API directly.*

**Acceptance criteria:**
- `requireRole` throws 401 when signed out, 403 when the role is wrong, and passes for an allowed role.
- A service scoped by `session.user.orgId` returns only the caller's org data; a cross-org read is impossible.

### Task 4.1: Authorization helpers

**Files:**
- Test: `lib/__tests__/auth-helpers.test.ts`
- Create: `lib/auth-helpers.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/auth-helpers.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { requireRole, requireSession } from "@/lib/auth-helpers";
import { ApiError } from "@/lib/http";
import type { Session } from "next-auth";

function sessionWith(role: "admin" | "manager" | "user"): Session {
  return { user: { id: "u1", email: "x@y.z", role, orgId: "org1" }, expires: "" } as Session;
}

describe("authorization helpers", () => {
  it("requireSession throws 401 when null", () => {
    try {
      requireSession(null);
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ApiError);
      expect((e as ApiError).status).toBe(401);
    }
  });

  it("requireRole allows a matching role", () => {
    expect(() => requireRole(sessionWith("admin"), "admin")).not.toThrow();
  });

  it("requireRole allows any of several roles", () => {
    expect(() => requireRole(sessionWith("manager"), "admin", "manager")).not.toThrow();
  });

  it("requireRole throws 403 for a non-matching role", () => {
    try {
      requireRole(sessionWith("user"), "admin");
      throw new Error("should have thrown");
    } catch (e) {
      expect((e as ApiError).status).toBe(403);
    }
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/auth-helpers.test.ts`
Expected: FAIL — `@/lib/auth-helpers` not found.

- [ ] **Step 3: Implement**

Create `lib/auth-helpers.ts`:

```typescript
import { ApiError } from "@/lib/http";
import type { Session } from "next-auth";
import type { Role } from "@prisma/client";

export function requireSession(session: Session | null): asserts session is Session {
  if (!session?.user) throw new ApiError(401, "UNAUTHENTICATED", "You must be signed in");
}

export function requireRole(
  session: Session | null,
  ...roles: Role[]
): asserts session is Session {
  requireSession(session);
  if (!roles.includes(session.user.role)) {
    throw new ApiError(403, "FORBIDDEN", "You do not have permission to do that");
  }
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/auth-helpers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: requireSession/requireRole authorization helpers"
```

### Task 4.2: Org-scoped service (listUsers) proving isolation

**Files:**
- Test: `lib/__tests__/users-list.test.ts`
- Create: `lib/services/users.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/users-list.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { listUsers } from "@/lib/services/users";
import type { Session } from "next-auth";

function org(name: string) {
  return prisma.organization.create({ data: { name } });
}
function adminOf(orgId: string): Session {
  return { user: { id: "a", email: "a@x.z", role: "admin", orgId }, expires: "" } as Session;
}

describe("listUsers", () => {
  it("returns only the caller's org users", async () => {
    const a = await org("A");
    const b = await org("B");
    await prisma.user.create({ data: { orgId: a.id, name: "A1", email: "a1@x.z" } });
    await prisma.user.create({ data: { orgId: b.id, name: "B1", email: "b1@x.z" } });

    const result = await listUsers(adminOf(a.id));
    expect(result.map((u) => u.email)).toEqual(["a1@x.z"]);
  });

  it("forbids non-admins", async () => {
    const a = await org("A");
    const manager = {
      user: { id: "m", email: "m@x.z", role: "manager", orgId: a.id },
      expires: "",
    } as Session;
    await expect(listUsers(manager)).rejects.toMatchObject({ status: 403 });
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/users-list.test.ts`
Expected: FAIL — `@/lib/services/users` not found.

- [ ] **Step 3: Implement**

Create `lib/services/users.ts`:

```typescript
import { prisma } from "@/lib/db";
import { requireRole } from "@/lib/auth-helpers";
import type { Session } from "next-auth";

export async function listUsers(session: Session | null) {
  requireRole(session, "admin");
  return prisma.user.findMany({
    where: { orgId: session.user.orgId },
    orderBy: { createdAt: "asc" },
  });
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/users-list.test.ts`
Expected: PASS — note `session.user.orgId` is valid here because `requireRole` asserts the session is non-null.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: org-scoped, admin-only listUsers service"
```

**DoD:** role checks and org-scoping live in services and are proven by tests, including a cross-org isolation test.

---

## Sprint 5 — Invite-Link User Creation & Acceptance

**Sprint Goal:** *As an admin, I create a user and receive an invite link; the invitee opens it, sets a password, and is activated and signed in.*

**Acceptance criteria:**
- `POST /api/users` (admin only) creates an inactive user and returns an invite link; non-admins get 403; bad input gets 400; a duplicate email gets 409.
- Accepting a valid invite sets the password, activates the user, and clears the token; an invalid/used token gives a friendly error.

### Task 5.1: createUser service

**Files:**
- Test: `lib/__tests__/users-create.test.ts`
- Modify: `lib/services/users.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/users-create.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { createUser } from "@/lib/services/users";
import type { Session } from "next-auth";

async function adminSession(): Promise<Session> {
  const org = await prisma.organization.create({ data: { name: "Warrior" } });
  return { user: { id: "a", email: "a@x.z", role: "admin", orgId: org.id }, expires: "" } as Session;
}

describe("createUser", () => {
  it("creates an inactive user with an invite token (admin)", async () => {
    const session = await adminSession();
    const user = await createUser(session, { name: "New", email: "new@x.z", role: "manager" });
    expect(user.active).toBe(false);
    expect(user.role).toBe("manager");
    expect(user.inviteToken).toBeTruthy();
  });

  it("rejects a non-admin with 403", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    const manager = { user: { id: "m", email: "m@x.z", role: "manager", orgId: org.id }, expires: "" } as Session;
    await expect(
      createUser(manager, { name: "New", email: "new@x.z", role: "user" }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("rejects a duplicate email within the org with 409", async () => {
    const session = await adminSession();
    await createUser(session, { name: "One", email: "dup@x.z", role: "user" });
    await expect(
      createUser(session, { name: "Two", email: "dup@x.z", role: "user" }),
    ).rejects.toMatchObject({ status: 409 });
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/users-create.test.ts`
Expected: FAIL — `createUser` is not exported.

- [ ] **Step 3: Implement** — append to `lib/services/users.ts`

Add these imports at the top of `lib/services/users.ts`:

```typescript
import { ApiError } from "@/lib/http";
import { randomBytes } from "node:crypto";
import type { Role } from "@prisma/client";
```

Add this function:

```typescript
export async function createUser(
  session: Session | null,
  input: { name: string; email: string; role: Role },
) {
  requireRole(session, "admin");
  const existing = await prisma.user.findUnique({
    where: { orgId_email: { orgId: session.user.orgId, email: input.email } },
  });
  if (existing) throw new ApiError(409, "EMAIL_TAKEN", "A user with that email already exists");

  const inviteToken = randomBytes(24).toString("hex");
  return prisma.user.create({
    data: {
      orgId: session.user.orgId,
      name: input.name,
      email: input.email,
      role: input.role,
      active: false,
      inviteToken,
    },
  });
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/users-create.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: admin createUser with invite token"
```

### Task 5.2: POST /api/users endpoint

**Files:**
- Test: `app/api/users/route.test.ts`
- Create: `app/api/users/route.ts`

- [ ] **Step 1: Write the failing test** (mocks `auth()` so the handler can be tested without the Auth.js runtime)

Create `app/api/users/route.test.ts`:

```typescript
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockAuth = vi.fn();
vi.mock("@/auth", () => ({ auth: () => mockAuth() }));

import { POST } from "./route";
import { prisma } from "@/lib/db";

function post(body: unknown) {
  return new Request("http://test/api/users", { method: "POST", body: JSON.stringify(body) });
}

describe("POST /api/users", () => {
  beforeEach(() => mockAuth.mockReset());

  it("creates a user and returns an invite link (admin)", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    mockAuth.mockResolvedValue({ user: { id: "a", email: "a@x.z", role: "admin", orgId: org.id }, expires: "" });

    const res = await POST(post({ name: "New", email: "new@x.z", role: "user" }), { params: {} });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.inviteLink).toMatch(/^\/invite\/[a-f0-9]+$/);
  });

  it("rejects a non-admin with 403", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    mockAuth.mockResolvedValue({ user: { id: "m", email: "m@x.z", role: "manager", orgId: org.id }, expires: "" });
    const res = await POST(post({ name: "New", email: "new@x.z", role: "user" }), { params: {} });
    expect(res.status).toBe(403);
  });

  it("rejects a bad body with 400", async () => {
    const org = await prisma.organization.create({ data: { name: "Warrior" } });
    mockAuth.mockResolvedValue({ user: { id: "a", email: "a@x.z", role: "admin", orgId: org.id }, expires: "" });
    const res = await POST(post({ name: "", email: "nope", role: "user" }), { params: {} });
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- app/api/users/route.test.ts`
Expected: FAIL — `./route` not found.

- [ ] **Step 3: Implement**

Create `app/api/users/route.ts`:

```typescript
import { NextResponse } from "next/server";
import { z } from "zod";
import { route } from "@/lib/route";
import { parseBody } from "@/lib/validate";
import { auth } from "@/auth";
import { createUser } from "@/lib/services/users";

const bodySchema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("A valid email is required"),
  role: z.enum(["admin", "manager", "user"]),
});

export const POST = route(async (req) => {
  const session = await auth();
  const input = await parseBody(bodySchema, req);
  const user = await createUser(session, input);
  return NextResponse.json({ id: user.id, inviteLink: `/invite/${user.inviteToken}` }, { status: 201 });
});
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- app/api/users/route.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: POST /api/users returns invite link"
```

### Task 5.3: acceptInvite service

**Files:**
- Test: `lib/__tests__/users-accept.test.ts`
- Modify: `lib/services/users.ts`

- [ ] **Step 1: Write the failing test**

Create `lib/__tests__/users-accept.test.ts`:

```typescript
import { describe, it, expect } from "vitest";
import { prisma } from "@/lib/db";
import { acceptInvite } from "@/lib/services/users";
import { verifyPassword } from "@/lib/password";

async function invitedUser(token: string) {
  const org = await prisma.organization.create({ data: { name: "Warrior" } });
  return prisma.user.create({
    data: { orgId: org.id, name: "Invitee", email: "inv@x.z", active: false, inviteToken: token },
  });
}

describe("acceptInvite", () => {
  it("activates the user, sets the password, clears the token", async () => {
    await invitedUser("tok-123");
    const updated = await acceptInvite("tok-123", "brandnew-pass");
    expect(updated.active).toBe(true);
    expect(updated.inviteToken).toBeNull();
    expect(await verifyPassword("brandnew-pass", updated.passwordHash!)).toBe(true);
  });

  it("rejects an unknown/used token with 404", async () => {
    await expect(acceptInvite("nope", "brandnew-pass")).rejects.toMatchObject({ status: 404 });
  });

  it("rejects a weak password with 400", async () => {
    await invitedUser("tok-456");
    await expect(acceptInvite("tok-456", "short")).rejects.toMatchObject({ status: 400 });
  });
});
```

- [ ] **Step 2: Run it to confirm it fails**

Run: `npm test -- lib/__tests__/users-accept.test.ts`
Expected: FAIL — `acceptInvite` is not exported.

- [ ] **Step 3: Implement** — append to `lib/services/users.ts`

Add this import at the top (alongside the existing ones):

```typescript
import { hashPassword } from "@/lib/password";
```

Add this function:

```typescript
export async function acceptInvite(token: string, password: string) {
  if (password.length < 8) {
    throw new ApiError(400, "WEAK_PASSWORD", "Password must be at least 8 characters");
  }
  const user = await prisma.user.findUnique({ where: { inviteToken: token } });
  if (!user) throw new ApiError(404, "INVALID_INVITE", "This invite link is invalid or already used");
  return prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(password), active: true, inviteToken: null },
  });
}
```

- [ ] **Step 4: Run it to confirm it passes**

Run: `npm test -- lib/__tests__/users-accept.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```powershell
git add -A
git commit -m "feat: acceptInvite activates user and sets password"
```

### Task 5.4: Invite acceptance page

**Files:**
- Create: `app/invite/[token]/page.tsx`

- [ ] **Step 1: Create the page**

Create `app/invite/[token]/page.tsx`:

```tsx
import { acceptInvite } from "@/lib/services/users";
import { signIn } from "@/auth";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <main className="mx-auto mt-24 max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-semibold">Set your password</h1>
      <form
        action={async (formData) => {
          "use server";
          const password = String(formData.get("password"));
          const user = await acceptInvite(token, password);
          await signIn("credentials", { email: user.email, password, redirectTo: "/" });
        }}
        className="space-y-4"
      >
        <label className="block">
          <span className="text-sm">New password (8+ characters)</span>
          <input name="password" type="password" required minLength={8} className="mt-1 w-full rounded border p-2" />
        </label>
        <button type="submit" className="w-full rounded bg-black p-2 text-white">
          Set password &amp; sign in
        </button>
      </form>
    </main>
  );
}
```

- [ ] **Step 2: Manual acceptance test**

With the dev server running and signed in as admin, create a user via the API and walk the invite:

```powershell
# Get an invite link (replace COOKIE with your session cookie from the browser dev tools,
# or simply create the user in Prisma Studio: npx prisma studio)
curl -X POST http://localhost:3000/api/users -H "Content-Type: application/json" -b "authjs.session-token=COOKIE" -d '{\"name\":\"Crew One\",\"email\":\"crew1@warrior.test\",\"role\":\"user\"}'
```

Open the returned `/invite/<token>` in a private browser window, set a password (8+ chars), submit → you are signed in as that user on `/`.

Expected: the invite link works once; reopening it shows the "invalid or already used" error.

- [ ] **Step 3: Commit**

```powershell
git add -A
git commit -m "feat: invite acceptance page"
```

**DoD:** full invite round-trip — admin creates user → link → set password → activated & signed in — works and is covered by service + endpoint tests.

---

## Sprint 6 — Deploy to Railway (the skeleton goes live)

**Sprint Goal:** *As the team, the app runs on Railway with managed Postgres, redeploys on git push, runs migrations and bootstraps the admin on deploy, and I can log in at a public URL.*

> Several steps here are **interactive** (they need your Railway account). For the provisioning steps, use the `railway` / `use-railway` skill, which drives the Railway CLI and MCP. There are no automated tests in this sprint — acceptance is verifying login in production.

**Acceptance criteria:**
- A public Railway URL serves the app.
- The bootstrap admin can sign in there.
- Pushing to the repo triggers a new deploy.

### Task 6.1: Production scripts

**Files:**
- Modify: `package.json`

- [ ] **Step 1: Add production scripts and move runtime deps**

Ensure `package.json` `"scripts"` contains:

```json
"build": "next build",
"start": "next start",
"postinstall": "prisma generate",
"db:deploy": "prisma migrate deploy",
"bootstrap": "tsx scripts/bootstrap.ts",
"release": "prisma migrate deploy && tsx scripts/bootstrap.ts"
```

Move `tsx` from devDependencies to dependencies (it runs at release time in production):

```powershell
npm install tsx
```

- [ ] **Step 2: Commit**

```powershell
git add -A
git commit -m "chore: production build, migrate, and release scripts"
```

### Task 6.2: Provision Railway (interactive)

- [ ] **Step 1: Create the project and Postgres** — via the `use-railway` skill, or:

```powershell
railway login
railway init
railway add --database postgres
```

- [ ] **Step 2: Set environment variables** (Railway dashboard → service → Variables)

```
DATABASE_URL      = ${{Postgres.DATABASE_URL}}   # reference the Postgres service
AUTH_SECRET       = <output of: npx auth secret --raw>
AUTH_TRUST_HOST   = true
NODE_ENV          = production
BOOTSTRAP_ADMIN_EMAIL    = you@warrior.test
BOOTSTRAP_ADMIN_PASSWORD = <a strong password>
BOOTSTRAP_ADMIN_NAME     = Tyler
```

- [ ] **Step 3: Set the deploy/start command** so migrations + bootstrap run before the server (Railway dashboard → service → Settings → Deploy → Custom Start Command):

```
npm run release && npm run start
```

### Task 6.3: Deploy and verify

- [ ] **Step 1: Deploy**

```powershell
railway up
```

(Or connect the GitHub repo in the Railway dashboard for auto-deploy on push.)

- [ ] **Step 2: Generate a public domain** (Railway dashboard → Settings → Networking → Generate Domain), then set `AUTH_URL = https://<your-domain>` and redeploy.

- [ ] **Step 3: Verify**

- Check deploy logs for `Bootstrap admin ready: you@warrior.test`.
- Visit `https://<your-domain>/` → redirected to `/login`.
- Sign in with the bootstrap admin → land on `/`.
- Push a trivial commit → confirm a new deploy triggers.

**DoD:** public URL live, admin logs in, migrations + bootstrap ran on deploy, push-to-deploy confirmed.

---

## Milestone 1 complete — what you have

A deployable Warrior app where: an admin account is bootstrapped, anyone can log in, **roles and org-scoping are enforced in services** (not just the UI), and admins invite crew via links. The reusable spine — error envelope, Zod validation, route wrapper, authorization helpers, Prisma + test harness — is in place for everything that follows.

**Deliberately deferred to a later milestone (not gaps):**
- The **admin user-management UI** (a screen to list/create users + copy invite links) — Milestone 1 ships the `listUsers`/`createUser` services and the `POST /api/users` endpoint; the Settings screen that calls them belongs with the rest of the admin UI in a later milestone. For now, invites are created via the API.
- **Password reset** = base spec §4 defines it as "admin regenerates an invite link." That's a thin variant of `createUser` (set a fresh `inviteToken` on an existing user) and lands with the user-management UI.

**Next plan:** Milestone 2 — *Domain & manager CRUD* (`assets`, `activity_types` with measurement templates, `schedules` + recurrence). When you're ready to plan it, re-invoke the writing-plans skill against the base spec's §5–§7. Watering/weather (the second spec) becomes Milestone 6, after the v1 loop is whole.
