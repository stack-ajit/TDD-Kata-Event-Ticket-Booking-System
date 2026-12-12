# Event Ticket Booking System

A full-stack event ticket booking application built for the Incubyte TDD Kata. Customers browse
and search upcoming events, book tickets and cancel their bookings. Administrators create, edit
and delete events and add seats.

> **Status: Phase 4 of 12 complete.** Users can register and log in, and the API has its
> security layer (token checks, admin-only checks, security headers, CORS, rate limiting).
> Event and booking features do not exist yet. This README grows with each phase, and every section below
> marked _pending_ will be filled with real results, not placeholders.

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
npm test
```

| Command                    | What it does                                    |
| -------------------------- | ----------------------------------------------- |
| `npm run dev`              | Start the API with reload (from Phase 1)        |
| `npm run db:deploy`        | Apply all migrations to the database in `.env`  |
| `npm run db:migrate`       | Create and apply a new migration (development)  |
| `npm run db:generate`      | Regenerate the Prisma client                    |
| `npm test`                 | Run all tests once                              |
| `npm run test:unit`        | Unit tests only                                 |
| `npm run test:integration` | Integration tests against PostgreSQL            |
| `npm run test:coverage`    | Tests with HTML coverage and a JUnit XML report |
| `npm run typecheck`        | TypeScript type check                           |
| `npm run lint`             | ESLint                                          |
| `npm run format:check`     | Prettier check                                  |

### 3. Frontend

_Pending (Phase 10)._

## API documentation

Full OpenAPI docs are pending (Phase 9). Endpoints available so far:

| Method | Path                 | Body                        | Success                |
| ------ | -------------------- | --------------------------- | ---------------------- |
| GET    | `/api/health`        | none                        | 200 `{ status: "ok" }` |
| POST   | `/api/auth/register` | `{ name, email, password }` | 201 `{ user, token }`  |
| POST   | `/api/auth/login`    | `{ email, password }`       | 200 `{ user, token }`  |

Errors always use `{ "error": { "code", "message", "details" } }`. Swagger UI will be served at `http://localhost:4000/api/docs`.

### Security

- Protected routes (from Phase 5) need `Authorization: Bearer <token>`. Tokens are HS256 JWTs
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
