# 🎟️ Event Ticket Booking System

A full-stack web app where people **find events and book tickets**, and admins **manage the
events**. Built test-first (TDD) for the Incubyte TDD Kata.

|              |                                                                                       |
| ------------ | ------------------------------------------------------------------------------------- |
| **Status**   | Complete: every requirement in the assessment is built and tested                     |
| **Stack**    | React + TypeScript (frontend) · Node.js + Express + TypeScript (backend) · PostgreSQL |
| **Tests**    | 688 automated tests (500 backend, 188 frontend), about 97% code coverage              |
| **API docs** | Swagger UI at `http://localhost:4000/api/docs` once the backend runs                  |

![Upcoming events](docs/screenshots/03-events.png)

## Contents

1. [What you can do](#1-what-you-can-do)
2. [Run it on your machine](#2-run-it-on-your-machine)
3. [How it works](#3-how-it-works)
4. [The booking rules](#4-the-booking-rules)
5. [API at a glance](#5-api-at-a-glance)
6. [How it was tested](#6-how-it-was-tested)
7. [Project structure](#7-project-structure)
8. [Screenshots](#8-screenshots)
9. [Troubleshooting](#9-troubleshooting)
10. [Real problems identified and corrected](#10-real-problems-identified-and-corrected)
11. [My AI Usage](#my-ai-usage)

## 1. What you can do

**As a customer**

- Sign up and log in.
- See all upcoming events: name, venue, category, date and time, price (₹) and seats left.
- Search by name or venue, and filter by category, dates and price.
- Book tickets: choose how many, see the total, confirm.
- See your bookings on **My bookings**, and cancel one before the event starts.

**As an admin** (the admin account is created by a setup command, see below)

- Create, edit and delete events.
- Add more seats to an event.

The app also handles the awkward cases: sold-out and already-started events can't be booked,
two people can't buy the same last seat, an event with bookings can't be deleted, and an
expired login sends you back to the login page with a clear message.
[Every screen in detail →](docs/FEATURES.md)

## 2. Run it on your machine

**You need:** [Node.js](https://nodejs.org) 22.12 or newer, and
[Docker Desktop](https://www.docker.com/products/docker-desktop/) (it runs the database).

**Step 1: start the database.** From the project folder:

```bash
docker compose up -d
```

**Step 2: set up and start the backend.**

```bash
cd backend
cp .env.example .env        # Windows cmd: copy .env.example .env
```

Open `backend/.env` and change two values:

- `JWT_SECRET`: any random text of 32+ characters. To generate one:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- `ADMIN_PASSWORD`: the admin's password (12+ characters, with uppercase, lowercase and a digit).
  If it contains `#`, `$` or spaces, wrap it in quotes.

Then:

```bash
npm ci                      # install (always npm ci, not npm install)
npm run db:deploy           # create the tables
npm run db:seed             # create the admin account
npm run db:seed:demo        # optional: add 6 sample events
npm run dev                 # API runs on http://localhost:4000
```

**Step 3: start the frontend** in a second terminal:

```bash
cd frontend
npm ci
npm run dev                 # app runs on http://localhost:5173
```

**Step 4: use it.** Open <http://localhost:5173>.

- Log in as admin with `ADMIN_EMAIL` (default `admin@example.com`) and your `ADMIN_PASSWORD`.
  You'll see an **Admin** link in the header.
- Or click **Sign up** to create a normal customer account.

**Run the tests** (the database must be running):

```bash
cd backend  && npm test     # 500 tests, including real PostgreSQL tests
cd frontend && npm test     # 188 tests
```

<details>
<summary>All npm commands</summary>

| Where    | Command                                       | What it does                                               |
| -------- | --------------------------------------------- | ---------------------------------------------------------- |
| backend  | `npm run dev`                                 | Start the API with auto-reload                             |
| backend  | `npm run db:deploy`                           | Apply database migrations                                  |
| backend  | `npm run db:seed`                             | Create the admin account from `ADMIN_*` in `.env`          |
| backend  | `npm run db:seed:demo`                        | Add six sample events (refuses to touch the test database) |
| backend  | `npm run test:unit` / `test:integration`      | Run one kind of test                                       |
| both     | `npm test`                                    | Run all tests once                                         |
| both     | `npm run test:coverage`                       | Tests plus an HTML coverage report and JUnit XML           |
| both     | `npm run typecheck` / `lint` / `format:check` | Code checks                                                |
| frontend | `npm run build`                               | Production build into `dist/`                              |

</details>

## 3. How it works

```
 Browser                      Backend (Express API)                Database
┌──────────────┐   HTTP     ┌───────────────────────────┐        ┌────────────┐
│ React app    │  + JWT     │ routes → validation (zod) │ Prisma │ PostgreSQL │
│ (Vite,       │ ─────────► │ → auth check → service    │ ─────► │ users      │
│  Tailwind)   │ ◄───────── │ → repository              │ ◄───── │ events     │
└──────────────┘   JSON     └───────────────────────────┘        │ bookings   │
                                                                 └────────────┘
```

- **Login:** the backend checks the password (stored only as a bcrypt hash) and returns a
  token (JWT) that lasts 1 hour. The app sends it with every request.
- **Every request** is checked on the server: is the token valid, and does this user's role
  allow it? Hiding a button in the app is never the only protection.
- **Money** is stored as whole paise (₹1,500.00 = 150000) so no rounding errors creep in. A
  booking keeps the price at booking time, even if the event price changes later.
- **No overselling:** seats are taken with a single database update that only succeeds if
  enough seats are left, so two people can never get the same last seat. A test fires 10
  requests at 3 seats and checks that exactly 3 succeed.

| Layer    | Tools                                                                  |
| -------- | ---------------------------------------------------------------------- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query |
| Backend  | Node.js, Express 5, TypeScript, zod (validation), jose (JWT), bcrypt   |
| Database | PostgreSQL 16 in Docker, Prisma                                        |
| Tests    | Vitest, Supertest, React Testing Library, MSW                          |
| Security | helmet headers, CORS allow-list, login rate limiting                   |

## 4. The booking rules

| Rule                                     | What happens                                                                  |
| ---------------------------------------- | ----------------------------------------------------------------------------- |
| Event codes are unique                   | Creating or renaming to a taken code: "Another event already uses this code." |
| Tickets must be 1 or more, whole numbers | Refused before anything changes                                               |
| Can't book more than the seats left      | "Only 2 seats are available." Nothing is booked                               |
| Can't book an event that has started     | Refused; the Book button is disabled in the app                               |
| Only the person who booked can cancel    | Anyone else, even an admin, is refused                                        |
| Cancel only before the event starts      | Refused after the start time                                                  |
| Cancelling returns the seats             | The seats go back to the event at once                                        |
| A booking can't be cancelled twice       | The second attempt is refused                                                 |
| Events with bookings can't be deleted    | The admin sees the reason; the event stays                                    |
| At most 100,000 seats per event          | Add seats says how many more are allowed                                      |

## 5. API at a glance

| Method | Path                        | Who        | What it does                     |
| ------ | --------------------------- | ---------- | -------------------------------- |
| POST   | `/api/auth/register`        | anyone     | Create an account                |
| POST   | `/api/auth/login`           | anyone     | Log in, get a token              |
| GET    | `/api/events`               | logged in  | List upcoming events             |
| GET    | `/api/events/search`        | logged in  | Search and filter events         |
| POST   | `/api/events`               | admin      | Create an event                  |
| PUT    | `/api/events/:id`           | admin      | Update an event                  |
| DELETE | `/api/events/:id`           | admin      | Delete an event                  |
| POST   | `/api/events/:id/book`      | logged in  | Book tickets: `{ "tickets": 2 }` |
| POST   | `/api/events/:id/add-seats` | admin      | Add seats: `{ "seats": 50 }`     |
| GET    | `/api/bookings/me`          | logged in  | My bookings                      |
| POST   | `/api/bookings/:id/cancel`  | the booker | Cancel a booking                 |

Errors always look like `{ "error": { "code": "...", "message": "...", "details": [] } }`.
Try every endpoint in Swagger UI at <http://localhost:4000/api/docs>.
[Full API reference: fields, limits, error codes and security →](docs/API.md)

## 6. How it was tested

**Test-driven development:** every feature started with a test that failed, then just enough
code to pass it, then a clean-up. You can see this in the git history: each `test:` commit
(the failing test, with how many failed) is followed by its `feat:` or `fix:` commit.

```bash
git log --oneline --reverse     # read the project's story, step by step
```

| Suite    | Tests                | Statements | Branches | Functions | Lines  |
| -------- | -------------------- | ---------- | -------- | --------- | ------ |
| Backend  | 500 passed, 0 failed | 96.91%     | 93.90%   | 97.91%    | 97.17% |
| Frontend | 188 passed, 0 failed | 97.89%     | 92.21%   | 98.58%    | 99.54% |

- **Backend tests** run against a real PostgreSQL database (a separate test database), not a
  fake, including tests that fire parallel requests to prove there's no overselling.
- **Frontend tests** use the real components, with the API mocked at the network level, plus
  full journeys (log in → search → book → cancel; admin creates → customer books → delete refused → added seats reach the customer).
- **Real-browser checks** in Chrome against the real backend at the end of each phase.

The full report, with JUnit XML and clickable HTML coverage, is in
[`docs/test-report/`](docs/test-report/SUMMARY.md).

## 7. Project structure

```
backend/      Express API: src/ (code), tests/ (unit + integration), openapi.yaml
frontend/     React app: src/ (code), tests/
docker/       Database setup script (creates the test database)
docs/         Screenshots, test report, API reference, feature details
prompts/      The full AI chat history behind this project
```

## 8. Screenshots

Taken in Chrome against the real backend, with the demo events (`npm run db:seed:demo`).

|                                                                                                      |                                                                                           |
| ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| ![Login](docs/screenshots/01-login.png) Login                                                        | ![Sign-up errors](docs/screenshots/02-register-errors.png) Sign-up with field errors      |
| ![Events](docs/screenshots/03-events.png) Upcoming events                                            | ![Filtered events](docs/screenshots/04-events-filtered.png) Search: concerts up to ₹1,000 |
| ![Booking dialog](docs/screenshots/05-booking-dialog.png) Booking dialog                             | ![Booked](docs/screenshots/06-booked.png) Booking confirmed                               |
| ![My bookings](docs/screenshots/07-my-bookings.png) My bookings                                      | ![Cancel](docs/screenshots/08-cancel-confirm.png) Cancel confirmation                     |
| ![Admin table](docs/screenshots/09-admin-table.png) Admin: events                                    | ![New event](docs/screenshots/10-admin-new-event.png) Admin: new event                    |
| ![Edit event](docs/screenshots/11-admin-edit.png) Admin: edit (seats read-only)                      | ![Add seats](docs/screenshots/12-admin-add-seats.png) Admin: add seats                    |
| ![Delete refused](docs/screenshots/13-admin-delete-refused.png) Admin: delete refused (has bookings) | ![Phone](docs/screenshots/14-mobile-events.png) Phone: events                             |
| ![Phone admin](docs/screenshots/15-mobile-admin.png) Phone: admin cards                              |                                                                                           |

## 9. Troubleshooting

| Problem                                                  | Fix                                                                                           |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `docker compose up` says it can't find the Docker engine | Open Docker Desktop and wait for "Engine running"                                             |
| Server won't start: `JWT_SECRET` error                   | Set a random `JWT_SECRET` of 32+ characters in `backend/.env`                                 |
| Admin login fails right after seeding                    | A `#` in `.env` starts a comment: quote the password, `ADMIN_PASSWORD="..."`, then seed again |
| Vitest: "Cannot find native binding" (Windows)           | Delete `node_modules` and run `npm ci`, never `npm install`                                   |
| `npm ci` fails with `EPERM`                              | Stop any running `npm run dev` first                                                          |
| The app says it can't reach the server                   | Start the backend; `CORS_ORIGIN` in `backend/.env` must be `http://localhost:5173`            |

## 10. Real problems identified and corrected

Issues found during design review, testing and real-machine runs, and how each one was fixed or guarded against.

| #   | Problem identified                                                    | Why it mattered                                                                                                | Correction or safeguard                                                                                                        |
| --- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Race condition when booking the last seats**                        | Two users could read the same available-seat count and both book seats that weren't available.                 | Use an atomic conditional SQL update to reserve seats, with the booking insert in the same transaction.                        |
| 2   | **Race conditions between booking, cancellation and event changes**   | An administrator changing or deleting an event could conflict with a booking or cancellation in progress.      | Define a consistent row-locking order: lock the event first, then the booking where needed.                                    |
| 3   | **Integer overflow in booking totals**                                | Multiplying a maximum ticket price by the maximum ticket count could exceed PostgreSQL's `INTEGER` range.      | Use `BIGINT` for totals and cast operands to `BIGINT` before multiplication in database constraints.                           |
| 4   | **Bcrypt password limit misunderstood as characters**                 | Bcrypt's limit concerns input bytes, not Unicode characters. Longer passwords could be handled incorrectly.    | Validate the 72-byte UTF-8 limit and reject oversized passwords rather than silently truncating them.                          |
| 5   | **Database rules could be bypassed by application validation**        | An API might validate data correctly, but another database write path could still insert invalid values.       | Add database constraints and test them using direct SQL, checking the expected PostgreSQL error codes.                         |
| 6   | **Event deletion could affect existing bookings**                     | Deleting an event with booking records could break booking history or relationships.                           | Use foreign-key restrictions and return `409 EVENT_HAS_BOOKINGS` when deletion is not allowed.                                 |
| 7   | **Cancellation could be applied more than once or by the wrong user** | Duplicate cancellation could incorrectly restore inventory; users must not cancel someone else's booking.      | Enforce ownership, event-start restrictions, one-time cancellation and seat restoration through transactional logic and tests. |
| 8   | **Duplicate event codes with different letter casing**                | Codes such as `rock-01` and `ROCK-01` could be treated as different values if normalization were inconsistent. | Normalize event codes before checking uniqueness and enforce uniqueness at the database level.                                 |
| 9   | **Test reports were not guaranteed by a single coverage command**     | Running Vitest with coverage alone does not automatically produce the required HTML and JUnit reports.         | Configure the reporters explicitly and verify that the expected reports are actually generated.                                |
| 10  | **A test timeout was too tight for an admin journey**                 | The journey test took around 14.5 seconds against a 15-second timeout, making intermittent failures possible.  | Increase both journey-test timeouts to 30 seconds (commit `3c99817`).                                                          |

## My AI Usage

_Draft written with Claude from the project's real history; the reflection is to be rewritten
in my own words before submission._

### Tools

- **Claude (Anthropic), in a claude.ai project.** The main tool, used for design, test-first
  pairing, reviews and delivery. It worked in a cloud sandbox (Linux, Node, PostgreSQL,
  headless Chrome) and reached my project folder on my Windows PC through the Claude desktop
  app.
- **ChatGPT (OpenAI) and other AI models.** Used alongside Claude as a second opinion: to
  discuss different ways of solving a problem, compare their trade-offs, and challenge the
  design until I reached the best option.

### How I used it

- **Design.** I gave Claude the assessment PDF and asked it to act as architect and reviewer.
  Together we turned the PDF into numbered requirements (labelled PDF, recommendation or
  assumption), a schema, an API contract, edge cases and a 13-phase TDD plan. I decided the
  open questions (for example: events need login, admins come from a seed, deleting an event
  with bookings is refused, PUT can't change seats). The design was reviewed again before any
  code.
- **Test-first pairing.** For each phase I approved a short brief, then Claude wrote the failing
  tests, ran them to show the failure, wrote the code, and ran the full suite, typecheck, lint
  and format. Each step is a separate commit with the `Co-authored-by: Claude` trailer, so the
  Red-Green history is visible.
- **Verification on my machine.** Claude delivered each phase's commits to my PC; I ran
  `npm ci`, the checks and the tests myself on Windows and reviewed before approving the next
  phase. I push to GitHub myself.
- **Real-browser checks.** At the end of each frontend phase Claude drove Chrome against the
  real backend: sign-up across origins, the last-seat race with two customers, admin flows,
  and phone layouts.
- **Records.** Claude kept a change log and a running project narrative (decisions, problems
  and fixes), which I used to prepare for the interview.

### What went wrong, and what caught it

AI-written code still needed checking, and several bugs only appeared outside the sandbox:

- A test helper used `URL.pathname` as a file path, which breaks on Windows; found when I ran
  the tests on my PC.
- The frontend assumed booking statuses in capitals (`CONFIRMED`) while the API sends
  `confirmed`; all tests passed because the fixtures made the same mistake. The real-browser
  check caught it, and a contract test now compares the frontend's lists with the OpenAPI file.
- Two files differing only in letter case (`EventForm.tsx`, `eventForm.ts`) worked on Linux and
  broke `tsc` on Windows; a test now forbids such pairs.
- Tests that were fast in the sandbox timed out on my slower PC.
- A save confirmation reappeared after a page reload (it lived in browser history).

Each was fixed test-first: a failing test, then the fix.

### Reflection

_To be rewritten by me._ AI made it practical to follow strict TDD with small commits, to cover
edge cases (concurrency, limits, accessibility) I might have skipped, and to keep thorough
records. It did not remove the need for judgement: I made the product decisions, and the most
useful bugs were found by running the real thing on my own machine rather than trusting a green
sandbox. The full chat history is in [`prompts/`](prompts/): a readable log with every prompt numbered, and the raw copy. Only passwords, tokens and personal details are redacted.
