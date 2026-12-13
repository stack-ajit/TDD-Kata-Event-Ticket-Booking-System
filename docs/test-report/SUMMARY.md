# Test report

Real runs of both test suites with coverage, generated with `npm run test:coverage` in
`backend/` and `frontend/` and copied here unedited.

| Suite    | Test files | Tests | Failed | Statements | Branches | Functions | Lines  |
| -------- | ---------- | ----- | ------ | ---------- | -------- | --------- | ------ |
| Backend  | 44         | 500   | 0      | 96.91%     | 93.90%   | 97.91%    | 97.17% |
| Frontend | 22         | 188   | 0      | 97.89%     | 92.21%   | 98.58%    | 99.54% |

**Where and when:** 13 Dec 2026, 16:25 IST, in Claude's Linux sandbox (Node 22.23.5,
PostgreSQL 16.15). Backend integration tests run against a real PostgreSQL database
(`ticketing_test`); the frontend tests run in jsdom with a fake API (MSW).

**Also run on the developer's Windows PC** (Node 22, Docker PostgreSQL 16), with the counts
reported at each phase: backend 489 of 489 at Phase 9 (the backend's last change before the
demo seed), frontend 188 of 188 at Phase 12a.

## Files

- Backend: [JUnit XML](backend/junit.xml), [HTML coverage](backend/coverage/index.html)
- Frontend: [JUnit XML](frontend/junit.xml), [HTML coverage](frontend/coverage/index.html)

Open the HTML files in a browser (they are static pages) to see coverage line by line.

## What is not measured here

- Coverage counts code run by tests; it does not prove the tests check the right things. The
  test names in the JUnit files describe what each one checks.
- Left out of the coverage numbers: backend `src/server.ts` and `src/scripts/` (entry points,
  tested by running them as real processes: server start-up and both seed scripts) and the
  generated Prisma client; frontend `src/main.tsx` (mounts the app, checked in real Chrome).
- Real-browser checks (Chrome against the real backend) were run at the end of each frontend
  phase and are described in the README; they are not part of these numbers.
