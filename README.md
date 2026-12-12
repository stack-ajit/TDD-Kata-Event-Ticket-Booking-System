# Event Ticket Booking System

A full-stack event ticket booking application built for the Incubyte TDD Kata. Customers browse
and search upcoming events, book tickets and cancel their bookings. Administrators create, edit
and delete events and add seats.

> **Status: Phase 7 of 12 complete.** Users can register, log in, list and search upcoming
> events, and book tickets; admins can create, edit and delete events. Everything sits behind
> the security layer (token checks, admin-only checks, security headers, CORS, rate limiting).
> Viewing and cancelling bookings and adding seats come in Phase 8. This README grows with
> each phase, and every section below marked _pending_ will be filled with real results, not
> placeholders.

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
frontend/    React single-page app (added in Phase 10)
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
npm test
```

| Command                    | What it does                                      |
| -------------------------- | ------------------------------------------------- |
| `npm run dev`              | Start the API with reload (from Phase 1)          |
| `npm run db:deploy`        | Apply all migrations to the database in `.env`    |
| `npm run db:seed`          | Create the admin account from `ADMIN_*` in `.env` |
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

_Pending (Phase 10)._

## API documentation

Full OpenAPI docs are pending (Phase 9). Endpoints available so far:

| Method | Path                   | Body                        | Success                 |
| ------ | ---------------------- | --------------------------- | ----------------------- |
| GET    | `/api/health`          | none                        | 200 `{ status: "ok" }`  |
| POST   | `/api/auth/register`   | `{ name, email, password }` | 201 `{ user, token }`   |
| POST   | `/api/auth/login`      | `{ email, password }`       | 200 `{ user, token }`   |
| GET    | `/api/events`          | none, any logged-in user    | 200 `{ data: [event] }` |
| GET    | `/api/events/search`   | query filters, any user     | 200 `{ data: [event] }` |
| POST   | `/api/events`          | event (see below), admin    | 201 event               |
| PUT    | `/api/events/:id`      | event without seats, admin  | 200 event               |
| DELETE | `/api/events/:id`      | none, admin                 | 204                     |
| POST   | `/api/events/:id/book` | `{ tickets }`, any user     | 201 booking             |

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
expects exactly 3 bookings.

Event errors: `400 VALIDATION_ERROR` (with field details, including a malformed `:id`),
`404 NOT_FOUND`, `409 EVENT_CODE_TAKEN`, `409 EVENT_HAS_BOOKINGS`, `409 EVENT_STARTED`, `409 INSUFFICIENT_SEATS`.

Errors always use `{ "error": { "code", "message", "details" } }`. Swagger UI will be served at `http://localhost:4000/api/docs`.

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

_Pending._ Reports from real test runs will be committed to `docs/test-report/` and summarised
here.

## Screenshots

_Pending._

## My AI Usage

_Pending, written as the project progresses._ This section will cover which AI tools were used,
how each was used, and a reflection on how AI affected the workflow. The complete chat history is
in [`prompts/`](prompts/).
