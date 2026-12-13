# API reference

## Interactive docs

With the API running, open **http://localhost:4000/api/docs** for Swagger UI. The raw
OpenAPI 3.1 document is at `http://localhost:4000/api/docs/openapi.yaml`, and its source is
[`backend/openapi.yaml`](../backend/openapi.yaml). It describes every endpoint with its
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

## Security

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
