# Project Brief: Event Ticket Booking System

A running, plain-language account of this project: where it started, what we decided and why,
how each part is built, what went wrong and how it was fixed. It is updated at the end of every
phase and whenever something notable happens.

_Last updated: 12 Dec 2026, 15:35 IST (Phase 2 done, audit warnings fixed, Phase 3 not started)._

---

## 1. The problem statement

The project is the **Incubyte TDD Kata: Event Ticket Booking System**. The assessment PDF asks
for a full-stack app where:

- Users **register and log in**, and the API uses **token-based authentication** (JWT).
- **Administrators** add, update and delete events, and add seats to an event.
- Users **view upcoming events**, **search** them (by name, venue, category, date range, price
  range), **book tickets**, see **their own bookings**, and **cancel** a booking.
- Data lives in a **real database**; an in-memory database is not allowed.
- The frontend is a **React + Tailwind single-page app**: login and register forms, an events
  dashboard with search and filters, a Book button (disabled when sold out or started), a
  My Bookings page with Cancel, and admin forms.

It also sets **business rules** that the system must enforce:

| Rule              | What it means                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------ |
| Unique event code | No two events share a code, on create or update                                                  |
| Ticket count      | Whole number, at least 1, not more than the seats available; invalid requests change nothing     |
| No past events    | An event that has started cannot be booked                                                       |
| Booking record    | Stores user, event, tickets, total price (price at booking time x tickets), booking time, status |
| Cancellation      | Only the booker, only before the event starts, returns the tickets to the event, never twice     |

And it sets **process rules**, which matter as much as the code:

- **Test-driven development**: tests first, and a visible Red, Green, Refactor pattern in the
  commit history.
- **Clean code** and SOLID principles.
- **Frequent, descriptive commits.**
- **AI transparency**: every AI-assisted commit carries a `Co-authored-by` trailer; the README has
  a "My AI Usage" section; every AI chat is saved, unedited, in a `prompts/` folder.
- A **fresh repository** whose first commit is dated after the assessment was received.
- Deliverables: README with setup steps and screenshots, a test report, optional deployment.

## 2. How we began

1. **The PDF was uploaded** to the project and treated as the single source of truth.
2. **Working rules were agreed** up front: Claude acts as senior architect, mentor and reviewer;
   no application code until the design is approved; small verifiable phases; failing test
   first; explain the _why_; separate mandatory requirements from recommendations; never claim a
   test ran unless it did; flag assumptions and security risks.
3. **A design phase came first.** Before any code, Claude wrote a design document covering
   requirements, architecture, database, API, edge cases, tests, folder structure, UI, roadmap,
   commit strategy and delivery checklist.
4. **The design was reviewed** by an outside critique, corrected, and then approved.
5. **Phase 0 and Phase 1** were built, following the roadmap.

The design document and its Change log tab live here:
https://claude.ai/artifact/MCKjQ5Z4SmTSxwUsrdvia6

## 3. Ideation: turning the PDF into a plan

### 3.1 Requirements traceability

Every requirement in the PDF was given an ID so nothing could be missed or quietly changed:

- `BE-*` backend platform, `AUTH-*` authentication, `API-*` the 11 endpoints, `EVT-*` event
  fields, `BR-*` business rules, `FE-*` frontend, `PR-*` process, `DL-*` deliverables.
- **50 requirements** in total. Each starts as Pending and only becomes Verified when a passing
  test or a checked artifact proves it.

**Why:** in an interview you can point to any rule in the PDF and show the test that proves it.

### 3.2 Labels: PDF vs recommendation vs assumption

Everything in the design is tagged **[PDF]** (mandatory), **[Rec]** (our recommendation) or
**[Assumption]** (filling a gap the PDF leaves open). This keeps us honest about what Incubyte
asked for versus what we chose.

## 4. Technology choices and why

| Area          | Choice                                          | Why                                                                                                                                            | Trade-off we accepted                                               |
| ------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Backend       | Node.js, TypeScript, Express 5                  | One of the PDF's options; small and explicit, easy to explain layer by layer; Express 5 passes async errors to the error handler automatically | NestJS would give more structure but adds decorators and DI "magic" |
| Database      | PostgreSQL 16 in Docker                         | Real transactions, row locks, CHECK and UNIQUE constraints back the business rules                                                             | Needs Docker Desktop                                                |
| Data access   | Prisma                                          | Typed queries, migrations, seeding                                                                                                             | CHECK constraints must be written by hand in SQL migrations         |
| Validation    | Zod                                             | One schema gives runtime checks and TypeScript types                                                                                           | One more library                                                    |
| Passwords     | bcrypt, cost 12                                 | Salted, deliberately slow, industry standard                                                                                                   | Only the first 72 bytes count, so we cap passwords at 72 bytes      |
| Tokens        | JWT (HS256, 1 hour)                             | Stateless, simple                                                                                                                              | No server-side revoke; logout drops the token                       |
| Token storage | localStorage                                    | Survives refresh, no CSRF handling                                                                                                             | Readable by any XSS; documented risk                                |
| Tests         | Vitest + Supertest, React Testing Library + MSW | One fast runner for both apps, native TypeScript                                                                                               | Jest is more common in older codebases                              |
| API docs      | OpenAPI YAML + Swagger UI                       | Reviewers can try the API in a browser                                                                                                         | Kept in sync by hand, checked by a contract test                    |
| Frontend      | React, TypeScript, Vite, Tailwind               | React and Tailwind are mandated; Vite is the standard build tool                                                                               | none                                                                |

**Prisma version note:** npm's `latest` tag for Prisma points at a release candidate (8.0.0-rc),
so we pinned the newest stable release, **Prisma 7.10.1**. Prisma 7 talks to Postgres through a
driver adapter (`@prisma/adapter-pg` with the `pg` driver), reads its settings from
`prisma.config.ts`, and generates the client into `src/generated/prisma` (git-ignored, rebuilt by
`npm ci`).

**Version note:** TypeScript 7 exists, but `typescript-eslint` only supports TypeScript below 6.1,
so we pinned **TypeScript 6.0.3**. All tool versions are pinned exactly so every machine installs
the same thing.

## 5. Architecture

```
Browser (React SPA)
   |  JSON over HTTP, "Authorization: Bearer <JWT>"
   v
Express API (/api/*)
   routes -> middleware (authenticate, requireRole, validate)
          -> controllers (HTTP only)
          -> services (business rules, transactions)
          -> repositories (database queries)
   |
   v
PostgreSQL (constraints are the last line of defence)
```

**Why layers:** each layer has one job (Single Responsibility). Controllers never touch the
database; services never see `req` or `res`; repositories never decide HTTP status codes. That
makes each part testable on its own and easy to explain.

**Error handling:** services throw a typed `AppError(status, code, message, details)`. One central
error handler turns it into the same JSON shape every time:

```json
{
  "error": { "code": "INSUFFICIENT_SEATS", "message": "Only 3 seats are available.", "details": [] }
}
```

400 means the request is malformed on its own; 409 means it is well-formed but conflicts with the
current data (sold out, duplicate code, already cancelled).

## 6. Database design and why

Three tables: **users**, **events**, **bookings**. A user has many bookings; an event has many
bookings.

Key decisions:

- **Money is stored as integer cents**, never floats, because `0.1 + 0.2` is not exactly `0.3` in
  JavaScript.
- **Price snapshot:** each booking stores the unit price at booking time, so later price changes
  never alter old bookings (the PDF requires the total to use the price at booking time).
- **Overflow protection:** price is capped at 10,000,000 cents and seats at 100,000. The largest
  total is 10^12 cents, which needs `BIGINT`. The CHECK casts before multiplying
  (`unit_price_cents::BIGINT * tickets::BIGINT`) because in Postgres INTEGER x INTEGER is computed
  as INTEGER and errors above about 2.1 billion.
- **`seats_available` has CHECK >= 0**, so even buggy code cannot oversell.
- **Event codes and emails are normalised** (uppercase codes, lowercase emails) before the UNIQUE
  check, so `rock-01` and `ROCK-01` collide.
- **Foreign keys use ON DELETE RESTRICT**, so deleting an event never silently destroys bookings.

## 7. The hardest problem: concurrency

Two people booking the last seat at the same moment must not both succeed.

**The naive way fails:** read seats, check in JavaScript, then write. Both requests read "1 seat
left" and both write.

**Our way:** one conditional SQL statement does the check and the decrement together:

```sql
UPDATE events
SET seats_available = seats_available - $tickets
WHERE id = $eventId AND starts_at > $now AND seats_available >= $tickets
RETURNING price_cents;
```

Postgres locks the row during the update, so the second request waits, re-checks, and matches
0 rows. The booking insert runs in the same transaction; if anything fails, everything rolls back.

**Locking rules** (added after the review): every operation that touches an event's seats or start
time locks the event row first, then the booking row if needed. One fixed order prevents
deadlocks, and a reschedule or delete can never slip in halfway through a booking or cancellation.

## 8. The design review and what it changed

An outside review called the design a strong start but asked for corrections. We checked each
point against the design:

| Review point                                                             | Verdict          | What changed                                                           |
| ------------------------------------------------------------------------ | ---------------- | ---------------------------------------------------------------------- |
| Cancellation could race with an admin editing or deleting the event      | Real gap         | Locking rules table; cancel locks event then booking                   |
| Money could overflow INTEGER                                             | Real gap         | Caps, BIGINT total                                                     |
| BIGINT total still overflows if INTEGER x INTEGER is multiplied first    | Real bug         | CHECK casts both sides to BIGINT                                       |
| Password limit was "72 characters", but bcrypt counts bytes              | Real gap         | Limit is 72 UTF-8 bytes; longer is rejected, never truncated           |
| `vitest run --coverage` alone does not write HTML and JUnit files        | Real gap         | Explicit reporter config, verified by running it                       |
| "In memory plus localStorage" was ambiguous                              | Wording          | localStorage only, cleared on logout or 401                            |
| Rollback on failure, 403 policy, admin cannot cancel others, genuine TDD | Already designed | Extra test assertions added                                            |
| Don't copy the PDF's example email for co-author                         | Partly disagree  | PDF's address is a placeholder; we use Anthropic's real Claude address |

## 9. Decisions you approved (11 Dec 2026)

| #   | Question                             | Decision                                                |
| --- | ------------------------------------ | ------------------------------------------------------- |
| Q1  | Do event list and search need login? | Yes; the PDF lists them under "Protected"               |
| Q2  | How is the first admin created?      | A seed script reads admin details from `.env`           |
| Q3  | Delete an event with bookings?       | Rejected with 409 `EVENT_HAS_BOOKINGS`                  |
| Q4  | Can PUT change seats?                | No; only booking, cancelling and add-seats change seats |
| Q5  | Does search include past events?     | No; upcoming only                                       |

These are **approved assumptions**, not rules from Incubyte.

## 10. How we work

- **Phases:** 13 phases (0 to 12), backend first. Each phase ends green and needs your go-ahead.
- **One TDD cycle:** write a test, run it and watch it fail for the right reason, commit (`test:`);
  write the least code to pass, run everything, commit (`feat:`); tidy up with tests green,
  commit (`refactor:`) only if something changed.
- **Commit messages:** Conventional Commits, with two blank lines and then
  `Co-authored-by: Claude <noreply@anthropic.com>`. Committed with `--cleanup=verbatim`, because
  git otherwise squashes the two blank lines into one.
- **Who commits:** from Phase 1, Claude commits under your git identity, after running every Red
  and Green step in its sandbox. You re-run the tests on your PC to confirm.
- **How code reaches your PC:** Claude mirrors your repo in its sandbox, makes the commits there,
  and fast-forwards them into your folder with a git bundle, so commit hashes are identical.
- **Pushing to GitHub:** Claude commits only to the repo on your PC and never pushes. You push
  with `git push origin main` when you are ready, so nothing reaches GitHub without you.
- **Records:** this brief (the story and the why) and the Change log tab (every action, with time).

## 11. Phase by phase

### Phase 0: project setup (11 Dec 2026)

**What:** the project skeleton, with no application code.

- Root: `.gitignore` (ignores `node_modules`, `.env`, the PDF and the old design file),
  `.gitattributes` (LF line endings on Windows too), `.editorconfig`, Prettier config,
  `README.md` skeleton with every section the PDF requires, `docker-compose.yml`.
- `docker-compose.yml` runs PostgreSQL 16 with two databases: `ticketing` (development) and
  `ticketing_test` (tests can wipe it freely).
- `backend/`: `package.json` with pinned tools, `tsconfig.json` (strict), `vitest.config.ts`
  (coverage HTML, tests run one file at a time because they share a database),
  `eslint.config.js`, `.env.example`.
- Empty `src/`, `tests/unit`, `tests/integration`, `tests/helpers`, `docs/`, `prompts/`.

**Why:** a fresh repo (DL-06) with tooling proven to work before the first test.

**Verified:** in Claude's sandbox (install, typecheck, lint, format, test report files created),
then on your PC. You made the first commit yourself.

### Phase 1: API skeleton (12 Dec 2026)

**What:** the Express app, a health check, and consistent errors. 7 commits:

| Commit             | Step     | What happened                                                                   |
| ------------------ | -------- | ------------------------------------------------------------------------------- |
| `test(health)`     | Red      | Test for `GET /api/health`; failed because `createApp` did not exist            |
| `feat(health)`     | Green    | `createApp()` builds the app without starting a server; `server.ts` starts it   |
| `test(errors)`     | Red      | Unknown route must return JSON 404; failed because Express sends an HTML page   |
| `feat(errors)`     | Green    | Catch-all handler returns the JSON error shape                                  |
| `test(errors)`     | Red      | Tests for `AppError`, generic 500s, malformed JSON as 400; failed               |
| `feat(errors)`     | Green    | `AppError` class and central `errorHandler`; `express.json` with a 10kb limit   |
| `refactor(errors)` | Refactor | 404s now go through the error handler, so the error shape is built in one place |

**Why `createApp()` without `listen()`:** tests hand the app straight to Supertest, with no port
and no running server.

**Why hide unexpected errors:** a 500 never includes the real message or stack trace, so secrets
or internals cannot leak. The test proves it by throwing an error containing a fake password.

**Verified:** 6 of 6 tests pass, 100% coverage of 24 statements, in the sandbox and on your PC.

### Phase 2: database schema and constraints (12 Dec 2026)

**What:** the three tables, created by three Prisma migrations, with the business rules enforced
by Postgres itself. 7 commits:

| Commit              | Step     | What happened                                                                               |
| ------------------- | -------- | ------------------------------------------------------------------------------------------- |
| `test(db)` users    | Red      | Raw SQL tests for the users table; failed with "relation users does not exist"              |
| `feat(db)` users    | Green    | `User` model, `create_users` migration, CHECK that emails are stored lowercased and trimmed |
| `test(db)` events   | Red      | Tests for unique code, code format, price and seat bounds, categories; failed               |
| `feat(db)` events   | Green    | `Event` model, `create_events` migration, five CHECK constraints, three indexes             |
| `test(db)` bookings | Red      | Tests for tickets, totals, overflow, status and cancelled_at, foreign keys; failed          |
| `feat(db)` bookings | Green    | `Booking` model, `create_bookings` migration, BIGINT total, four CHECKs, RESTRICT deletes   |
| `refactor(db)`      | Refactor | Postgres error codes moved into one shared `PG_ERROR` map                                   |

**How the tests work:** before any test runs, a Vitest global setup runs `prisma migrate deploy`
on `ticketing_test`. Each test empties the tables first. The constraint tests use **plain SQL,
not Prisma**, on purpose: they prove the database rejects bad data even if application code is
bypassed. Each test checks the exact Postgres error code (23505 unique, 23514 check, 23503
foreign key, 22P02 bad enum value, 22001 value too long).

**What the database now guarantees:**

- Emails are unique and stored lowercased; roles are only `user` or `admin`.
- Event codes are unique, 3 to 32 characters of A-Z, 0-9 and hyphen; name and venue are not blank.
- Price is 0 to 10,000,000 cents; seats are 0 to 100,000, so seats can never go negative.
- A booking has 1 to 100,000 tickets, and its total always equals unit price x tickets.
- A booking's `cancelled_at` is set exactly when its status is `cancelled`.
- An event or user with any booking, cancelled ones included, cannot be deleted.

**Why cast before multiplying, shown for real:** in Postgres, `SELECT 10000000::int * 100000::int`
fails with "integer out of range", while the same values cast to BIGINT give 1000000000000. A test
stores that largest total to prove the CHECK does not overflow.

**Why Prisma for tables but SQL for CHECKs:** Prisma's schema language has no CHECK constraints,
so the generated migration SQL is edited by hand to add them. Every hand-written part is marked
with a comment in the migration file.

**Verified:** 38 of 38 tests pass in Claude's sandbox against Postgres 16, along with typecheck,
lint and format. A clean `npm ci` regenerates the Prisma client. Coverage stays at 100% of the 24
application statements, since Phase 2 adds schema and migrations rather than application code.

## 12. Problems we hit and how we solved them

| #   | Problem                                                                   | Cause                                                                                                         | Fix                                                                                                                                     | Lesson                                                         |
| --- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| 1   | Could not connect the GitHub repo                                         | Your GitHub account is not linked to Claude                                                                   | Worked in your local folder instead                                                                                                     | Local-first works; GitHub can be linked later                  |
| 2   | Claude's file access on your PC had no internet                           | The device sandbox is offline                                                                                 | Installs and tests run in Claude's cloud sandbox; files copied across                                                                   | Verify where the network is before planning                    |
| 3   | TypeScript 7 could not be used                                            | `typescript-eslint` supports TypeScript below 6.1 only                                                        | Pinned TypeScript 6.0.3                                                                                                                 | Check peer dependencies before picking "latest"                |
| 4   | First commit had no co-author line, and lost a word                       | The PowerShell block was not run as given                                                                     | Amended the commit in cmd with `-m` parts                                                                                               | Check every commit with `git log`                              |
| 5   | Two blank lines before the trailer became one                             | git's default cleanup collapses blank lines                                                                   | Commit with `--cleanup=verbatim`                                                                                                        | Small format rules need tooling, not memory                    |
| 6   | PowerShell commands did not work                                          | You use cmd, which has no here-strings                                                                        | Gave cmd-compatible commands                                                                                                            | Ask which shell before giving commands                         |
| 7   | Vitest crashed: "Cannot find native binding"                              | `npm install` on Windows rewrote `package-lock.json` and dropped the Windows build of rolldown (npm bug 4828) | Restored the lock with `git checkout`, deleted `node_modules`, ran `npm ci`                                                             | Always use `npm ci` after pulling                              |
| 8   | `docker compose up` failed: cannot find docker engine                     | Docker Desktop was not running                                                                                | Opened Docker Desktop and waited for "Engine running"                                                                                   | The CLI needs the desktop app running                          |
| 9   | Image pull failed: Docker Hub auth returned 500                           | Stale Docker Hub credentials                                                                                  | `docker logout`, then pull again                                                                                                        | Fallback mirror: `public.ecr.aws/docker/library/postgres`      |
| 10  | A "too long" event code test expected a CHECK error (23514) but got 22001 | `VARCHAR(32)` rejects the value before the CHECK runs                                                         | Corrected that test to expect 22001, and said so in the commit message                                                                  | The database still rejects it; tests must name the real reason |
| 11  | Prettier tried to format the generated Prisma client                      | Prettier reads `.prettierignore` from the folder it runs in, not the repo root                                | Added `backend/.prettierignore`                                                                                                         | Tool config is resolved per working directory                  |
| 12  | npm's `latest` Prisma was a release candidate                             | Prisma tags its 8.0 RC as `latest`                                                                            | Pinned the stable 7.10.1                                                                                                                | Read dist-tags, not just "latest"                              |
| 13  | `npm ci` reported 3 high vulnerabilities                                  | One ReDoS advisory in `effect` 3.20.0, pinned by the Prisma CLI (dev only)                                    | npm `overrides` pins `effect` to 3.22.6; audit clean, all tests pass; `npm audit fix --force` avoided because it downgrades Prisma to 6 | Read what an audit fix would actually do before running it     |

## 13. Where we are now

- **Done:** design approved; Phase 0 (setup); Phase 1 (API skeleton); Phase 2 (database schema
  and constraints); Postgres running on your PC.
- **Next:** Phase 3, register and login: password hashing with bcrypt, JWT tokens, and the
  72-byte password limit.
- **Then:** auth, auth middleware (4), event CRUD (5), list and search (6), booking (7), my
  bookings, cancel and add seats (8), OpenAPI docs (9), frontend (10 to 12), delivery.

## 14. Interview questions you should be ready for

**Why did you write the test before the code?** So each behaviour is defined before it exists,
and the commit history proves it: every `feat` commit follows a `test` commit that failed.

**How do you stop two people buying the last ticket?** One conditional `UPDATE ... WHERE
seats_available >= $tickets` inside a transaction. Postgres row locking makes the second request
wait and then fail cleanly. A CHECK constraint backs it up, and a test fires 10 parallel requests
at 3 seats.

**Why store money in cents?** Floats cannot represent most decimals exactly; integers can.

**Why store the price on the booking?** The PDF says the total uses the price at booking time.
If an admin changes the price later, old bookings must not change.

**Why 409 and not 400 for "not enough seats"?** The request is valid on its own; it conflicts
with the current state of the data. 400 is for malformed requests.

**What does the JWT prove, and what doesn't it?** It proves who the user is and that the token
is unexpired. It does not grant admin rights; a separate `requireRole('admin')` check does that.

**Why not hide the Cancel button and call it secure?** UI checks are for usability. The server
checks ownership on every cancel.

**Why test the database directly when the API will validate input anyway?** Defence in depth.
Zod validation in the API is the first check and gives friendly errors; database constraints are
the last line, and they still hold if a bug or a future code path skips validation.

**How did you use AI?** Claude designed with you, wrote tests and code in small steps, and ran
them; you reviewed each phase, ran the tests on your own PC, and made the decisions. Every
AI-assisted commit has a co-author trailer, and the full chat history goes in `prompts/`.
