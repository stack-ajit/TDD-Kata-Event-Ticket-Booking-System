# Features in detail

What each screen does, and how it behaves in edge cases.

## Customer screens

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

## Admin screens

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

## Notes

A contract test checks that the frontend's fixed value lists (booking statuses, event
categories) match `backend/openapi.yaml`, so test fixtures can't drift from the real API.

**Security note.** The token in `localStorage` could be read by injected script (XSS). The app
never inserts raw HTML, and React escapes all text it renders.
