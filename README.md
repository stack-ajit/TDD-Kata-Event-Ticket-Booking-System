# Event Ticket Booking System

A full-stack event ticket booking application built for the Incubyte TDD Kata. Customers browse
and search upcoming events, book tickets and cancel their bookings. Administrators create, edit
and delete events and add seats.

> **Status: all features complete (Phases 0 to 12a); Phase 12b, final delivery, in progress.** The backend API is feature-complete and documented:
> users can register, log in, list and search upcoming events, book tickets, see their bookings
> and cancel them; admins can also create, edit and delete events and add seats, all behind the
> security layer (token checks, admin-only checks, security headers, CORS, rate limiting), with
> interactive OpenAPI docs at `/api/docs`. The React frontend has sign-up, login, logout,
> session expiry, route guards, the event list with search and filters, booking, and My bookings
> with cancellation, and the admin screens to create, edit and delete events and add seats. Sections marked _pending_ will be filled with real results, not placeholders.

## Tech stack

| Layer    | Choice                                                                      |
| -------- | --------------------------------------------------------------------------- |
| Backend  | Node.js, TypeScript, Express                                                |
| Database | PostgreSQL 16 (Docker), Prisma                                              |
| Auth     | JWT, bcrypt password hashing                                                |
| Frontend | React, TypeScript, Vite, Tailwind CSS                                       |
| Testing  | Vitest, Supertest, React Testing Library, real PostgreSQL integration tests |
| API docs | OpenAPI 3 with Swagger UI                                                   |

## Repository layout

```
backend/     Express API (src/), tests (tests/unit, tests/integration), tooling config
frontend/    React single-page app (src/, tests/)
docker/      Database init script (creates the test database)
docs/        Screenshots and test reports
prompts/     Complete, unedited AI chat history, as exported
```

## Running locally

### Prerequisites

- Node.js 22.12 or newer
- Docker Desktop (for PostgreSQL)

### 1. Start PostgreSQL

```bash
docker compose up -d
```

This starts PostgreSQL 16 on port 5432 with two databases: `ticketing` for development and
`ticketing_test` for integration tests.

### 2. Backend

```bash
cd backend
cp .env.example .env    # Windows cmd: copy .env.example .env, then set JWT_SECRET
npm ci                  # also generates the Prisma client
npm run db:deploy       # apply migrations to the development database
npm run db:seed         # create the admin from ADMIN_* in .env (set a strong ADMIN_PASSWORD first)
npm run db:seed:demo    # optional: six sample events, so the app has something to show
npm test
npm run dev             # API on http://localhost:4000
```

**Windows notes.** In cmd, use `copy .env.example .env`. Always install with `npm ci`, not
`npm install` (on Windows, `npm install` can drop platform packages from the lock file). In
`.env`, quote any value that contains `#` or spaces, e.g. `ADMIN_PASSWORD="Pa55#word-2026"`.
If `npm ci` fails with `EPERM`, stop running dev servers first. Log in to the app with
`ADMIN_EMAIL` and `ADMIN_PASSWORD` from `.env` to reach the admin pages.

| Command                    | What it does                                      |
| -------------------------- | ------------------------------------------------- |
| `npm run dev`              | Start the API with reload (from Phase 1)          |
| `npm run db:deploy`        | Apply all migrations to the database in `.env`    |
| `npm run db:seed`          | Create the admin account from `ADMIN_*` in `.env` |
| `npm run db:seed:demo`     | Add six sample events (never the test database)   |
| `npm run db:migrate`       | Create and apply a new migration (development)    |
| `npm run db:generate`      | Regenerate the Prisma client                      |
| `npm test`                 | Run all tests once                                |
| `npm run test:unit`        | Unit tests only                                   |
| `npm run test:integration` | Integration tests against PostgreSQL              |
| `npm run test:coverage`    | Tests with HTML coverage and a JUnit XML report   |
| `npm run typecheck`        | TypeScript type check                             |
| `npm run lint`             | ESLint                                            |
| `npm run format:check`     | Prettier check                                    |

### 3. Frontend

Start the backend first (`npm run dev` in `backend`), then in a second terminal:

```bash
cd frontend
npm ci
npm run dev             # http://localhost:5173
npm test
```

The app calls the API directly at `VITE_API_URL` (default `http://localhost:4000`); there is no
dev proxy. To point it elsewhere, copy `frontend/.env.example` to `frontend/.env` and change
the value. The backend's `CORS_ORIGIN` must allow the frontend's origin
(`http://localhost:5173` by default). From any other origin the browser blocks the responses,
and the login form says it cannot reach the server.

| Command                 | What it does                                    |
| ----------------------- | ----------------------------------------------- |
| `npm run dev`           | Start the app with hot reload on port 5173      |
| `npm run build`         | Type check and build to `dist/`                 |
| `npm test`              | Run all tests once (Vitest, jsdom, MSW)         |
| `npm run test:coverage` | Tests with HTML coverage and a JUnit XML report |
| `npm run typecheck`     | TypeScript type check                           |
| `npm run lint`          | ESLint (including React hooks rules)            |
| `npm run format:check`  | Prettier check                                  |

**What works so far:**

- **Sign up and log in.** Fields are checked before sending, using the same limits as the API
  (name up to 100 characters; password at least 8 characters and at most 72 bytes). Server
  errors appear next to the right field, or in an alert. Signing up logs you in and opens the
  events page.
- **Staying logged in.** The token and user are kept in `localStorage`, so a reload keeps you
  logged in. A saved session that is malformed is discarded.
- **Session expiry.** If any request made with your token gets `401`, the app logs you out and
  shows "Your session has expired. Please log in again." on the login page. After you log in,
  it takes you back to the page you were on. A wrong password at login is not treated as an
  expired session, and old requests can't end a newer session, so there are no redirect loops.
- **Route guards.** Logged-out visitors are sent to login. Normal users are sent from the admin
  page to the events page. Logged-in users are sent away from login and sign-up. These guards
  only hide screens; the API checks the token and role on every request.
- **Layout.** A header with navigation (the Admin link only for admins), your name, Log out, and
  a skip link for keyboard users. It wraps on small screens.

- **Events.** Upcoming events in API order (soonest first), 1, 2 or 3 per row by screen size.
  Each card shows the category, name, local date and time, venue, seats left and the price in
  rupees (₹1,500.00, Indian digit grouping; ₹0 shows as "Free"). Badges say "Only N left" (10
  or fewer), "Sold out" or "Started", in words as well as colour. Loading, empty and error states
  are shown; an error has a Retry button.
- **Search and filters.** Name, venue, category, a date range and a price range in rupees.
  Typing sends nothing: filters apply only on **Search** or Enter. They are kept in the URL
  (days and rupees, e.g. `/events?q=rock&max=2000`), so a link or reload shows the same results;
  **Clear** empties the boxes and the URL. The app sends them to `/api/events/search` as paise
  and as ISO times for the start and end of each local day. Bad amounts and reversed ranges are
  caught before sending; if the API still rejects a search, its message is shown.
- **Booking.** **Book** opens a dialog with the event details, a ticket count from 1 to the
  seats left, and the total. A sold-out or started event's button is disabled and says why.
  After booking, a confirmation links to My bookings and the seat counts reload. If someone
  else took the seats first, the dialog stays open with the API's message ("Only 1 seat is
  available." / "This event is sold out.") and the new count.
- **My bookings.** Each booking's status (Confirmed / Cancelled), tickets, unit price, total,
  and when it was booked or cancelled. **Cancel booking** appears only when the API says the
  booking can be cancelled, and asks first: "Cancel 2 tickets for Rock Night? This cannot be
  undone." (Keep booking has focus, so Enter is safe.)
- **Dialogs** keep focus inside, close with Escape, and give focus back to the button that
  opened them.

- **Admin: events table** (admins only, at `/admin`). Upcoming events with code, name and
  venue, category, local start time, price, seats left and status, plus Edit, Add seats and
  Delete. Below 768px wide it becomes a list of cards with the same details and actions. Loading,
  empty and error states are shown. Like the customer list, it shows upcoming events only.
- **Admin: create and edit** (`/admin/events/new`, `/admin/events/:id/edit`). Price in rupees,
  start time in your local time (sent as ISO with its offset, e.g. `+05:30`). The form applies
  the API's own limits before sending (code of 3 to 32 letters, digits or hyphens; name and
  venue up to 150 characters; a future start; price up to ₹1,00,000; 0 to 1,00,000 seats), and
  the API's field errors (such as "Another event already uses this code.") appear beside the
  right box. Seats are read-only when editing: use Add seats.
- **Admin: Add seats** dialog. A whole number from 1 up to the room left under the 1,00,000
  seat cap; the API's `SEAT_LIMIT_EXCEEDED` and `EVENT_STARTED` messages are shown in the dialog.
- **Admin: Delete** asks "Delete Rock Night (ROCK-2099)? This cannot be undone." An event with
  any booking can't be deleted: the API's message is shown and the event stays.

A contract test checks that the frontend's fixed value lists (booking statuses, event
categories) match `backend/openapi.yaml`, so test fixtures can't drift from the real API.

**Security note.** The token in `localStorage` could be read by injected script (XSS). The app
never inserts raw HTML, and React escapes all text it renders.

## API documentation

With the API running, open **http://localhost:4000/api/docs** for Swagger UI. The raw
OpenAPI 3.1 document is at `http://localhost:4000/api/docs/openapi.yaml`, and its source is
[`backend/openapi.yaml`](backend/openapi.yaml). It describes every endpoint with its
authentication, admin-only marker (`x-required-role: admin`), request limits, response schemas
and every error response. To try a protected endpoint, log in, copy the `token`, and paste it
into **Authorize**.

**The docs are public on purpose.** They show the API contract (paths, fields, limits, error
codes), not data: every real endpoint still needs its token and role. They are on by default,
in production too. Set `DOCS_ENABLED=false` in `.env` to turn them off; then both URLs answer
the normal `404 NOT_FOUND`. The value must be exactly `true` or `false`; anything else stops the
server at startup.

The docs keep the same security headers and Content-Security-Policy as every other route.
Swagger UI loads only same-origin scripts, so no CSP exception was needed.

Tests keep the document honest: it must validate as OpenAPI 3.1; the routes in the YAML and in
Express must match both ways; every error code the backend sends must be listed (and no
others); the documented limits must equal the constants in code; `401` and `403` must happen
exactly where the document says; and real responses across the whole booking lifecycle are
checked against the documented schemas.

Summary of the endpoints:

| Method | Path                        | Body                        | Success                   |
| ------ | --------------------------- | --------------------------- | ------------------------- |
| GET    | `/api/health`               | none                        | 200 `{ status: "ok" }`    |
| POST   | `/api/auth/register`        | `{ name, email, password }` | 201 `{ user, token }`     |
| POST   | `/api/auth/login`           | `{ email, password }`       | 200 `{ user, token }`     |
| GET    | `/api/events`               | none, any logged-in user    | 200 `{ data: [event] }`   |
| GET    | `/api/events/search`        | query filters, any user     | 200 `{ data: [event] }`   |
| POST   | `/api/events`               | event (see below), admin    | 201 event                 |
| PUT    | `/api/events/:id`           | event without seats, admin  | 200 event                 |
| DELETE | `/api/events/:id`           | none, admin                 | 204                       |
| POST   | `/api/events/:id/book`      | `{ tickets }`, any user     | 201 booking               |
| POST   | `/api/events/:id/add-seats` | `{ seats }`, admin          | 200 event                 |
| GET    | `/api/bookings/me`          | none, any user              | 200 `{ data: [booking] }` |
| POST   | `/api/bookings/:id/cancel`  | none, the booker only       | 200 booking               |

**Event body:** `{ code, name, venue, category, startsAt, priceCents, seatsAvailable }`, all
required. `code` is 3 to 32 letters, digits or hyphens (stored uppercase, unique); `name` and
`venue` are 1 to 150 characters; `category` is `concert`, `conference`, `sports`, `theatre` or
`other`; `startsAt` is an ISO 8601 date-time in the future; `priceCents` is 0 to 10,000,000;
`seatsAvailable` is 0 to 100,000. Unknown fields are rejected. Responses add `id`, `isSoldOut`
and `hasStarted`.

**PUT** replaces every field except `seatsAvailable`; sending seats is a 400 (seats change only
through bookings and add-seats). Events with bookings can be rescheduled, but only to a future
time. **DELETE** is refused with `409 EVENT_HAS_BOOKINGS` if the event has any booking,
cancelled ones included.

**Listing and search** return only events starting after now, soonest first; sold-out events
are included with `isSoldOut: true`. Search filters are all optional and combine with AND:
`q` (part of the name) and `venue` (part of the venue), both case-insensitive with `%` and `_`
matched literally; `category`; `from` and `to` (ISO 8601 date-times, inclusive);
`minPrice` and `maxPrice` (whole cents, inclusive). Empty values are ignored. Unknown parameters,
invalid values and reversed ranges are a 400. There is no pagination.

**Booking** (`POST /api/events/:id/book`) is open to any logged-in user, admins included.
`tickets` must be a JSON integer from 1 to 100,000; there is no other per-booking limit. Checks
run in this order: the event exists (404), it has not started (`409 EVENT_STARTED`), and it has
enough seats (`409 INSUFFICIENT_SEATS`, with the seats left in the message). A failed booking
changes nothing. The response is `{ id, event: { id, code, name, startsAt }, tickets,
unitPriceCents, totalPriceCents, status, bookedAt }`; the unit price is the event price at
booking time and never changes afterwards. Seats are taken with one conditional `UPDATE`, so
simultaneous requests can never book the same seat; a test fires 10 requests at 3 seats and
expects exactly 3 bookings. If the token's account no longer exists, booking is a
`401 UNAUTHENTICATED`.

**My bookings** (`GET /api/bookings/me`) lists the caller's bookings, newest first, confirmed
and cancelled. The user always comes from the token. Each booking adds `cancelledAt` and
`canCancel` (true while it is confirmed and the event has not started).

**Cancel** (`POST /api/bookings/:id/cancel`) is for the person who booked, admins included only
for their own bookings. Checks run in this order: the booking exists (404), the caller owns it
(`403 FORBIDDEN`), it is still confirmed (`409 ALREADY_CANCELLED`), and the event has not
started (`409 EVENT_STARTED`). On success the booking is marked cancelled and its tickets go
back to the event in the same transaction. The transaction locks the event row and then the
booking row (the same event-first order as booking and delete), so cancelling the same booking
twice at once returns the seats only once.

**Add seats** (`POST /api/events/:id/add-seats`, admin) takes `{ seats }`, an integer from 1 to
100,000. An event that has started is a `409 EVENT_STARTED`. The total can't pass 100,000: a
request that would is a `409 SEAT_LIMIT_EXCEEDED` that says how many seats can still be added.

Event errors: `400 VALIDATION_ERROR` (with field details, including a malformed `:id`),
`404 NOT_FOUND`, `409 EVENT_CODE_TAKEN`, `409 EVENT_HAS_BOOKINGS`, `409 EVENT_STARTED`, `409 INSUFFICIENT_SEATS`,
`409 SEAT_LIMIT_EXCEEDED`. Booking errors add `409 ALREADY_CANCELLED` and `403 FORBIDDEN`
(cancelling someone else's booking).

Errors always use `{ "error": { "code", "message", "details" } }`.

**Request bodies** are JSON, at most 10 KB, in UTF-8. A larger body is a
`413 PAYLOAD_TOO_LARGE`; a JSON body that declares another charset is a
`415 UNSUPPORTED_MEDIA_TYPE`. A body that is not valid JSON is a `400 VALIDATION_ERROR`.

### Security

- Protected routes need `Authorization: Bearer <token>`. Tokens are HS256 JWTs
  that expire after one hour; the signature, expiry, user id and role are all checked.
- A missing, malformed, invalid or expired token gets `401 UNAUTHENTICATED`. A valid token
  without the admin role on an admin route gets `403 FORBIDDEN`.
- `/api/auth/*` is rate limited per IP: 10 requests per 15 minutes by default
  (`AUTH_RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_WINDOW_MS`). Over the limit:
  `429 RATE_LIMITED` with a `Retry-After` header.
- CORS allows only `CORS_ORIGIN` (the frontend). CORS controls which websites a browser lets
  read the API's responses; it is not authentication, so every protected route still checks
  the token.
- helmet adds standard security headers and removes `X-Powered-By`.

## Test report

Full reports from real runs are in [`docs/test-report/`](docs/test-report/SUMMARY.md): JUnit XML
and HTML coverage for both suites.

| Suite    | Tests                | Statements | Branches | Functions | Lines  |
| -------- | -------------------- | ---------- | -------- | --------- | ------ |
| Backend  | 500 passed, 0 failed | 96.91%     | 93.90%   | 97.91%    | 97.17% |
| Frontend | 188 passed, 0 failed | 97.89%     | 92.21%   | 98.58%    | 99.54% |

Backend integration tests run against a real PostgreSQL database, including concurrency tests
that fire parallel bookings at the last seats. Every feature was built test-first: each `feat`
or `fix` commit follows a `test` commit whose tests failed (the commit message records how
many).

## Screenshots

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

## My AI Usage

_Draft written with Claude from the project's real history; the reflection is to be rewritten
in my own words before submission._

### Tools

- **Claude (Anthropic), in a claude.ai project.** The only AI tool used. It worked in a cloud
  sandbox (Linux, Node, PostgreSQL, headless Chrome) and reached my project folder on my
  Windows PC through the Claude desktop app.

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
sandbox. The complete, unedited chat history is in [`prompts/`](prompts/).
