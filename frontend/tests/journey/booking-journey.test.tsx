import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { MyBooking } from '../../src/api/bookings';
import type { EventItem } from '../../src/api/events';
import { API, loginOk } from '../helpers/fixtures';
import { makeEvent } from '../helpers/events';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

/**
 * A small in-memory API that keeps seats and bookings consistent, so the
 * whole journey runs through real page flows rather than canned answers.
 */
function fakeApi(events: EventItem[]) {
  const bookings: MyBooking[] = [];
  const byId = (id: string) => events.find((event) => event.id === id)!;
  const withSeats = (event: EventItem, by: number) => {
    const seatsAvailable = event.seatsAvailable + by;
    Object.assign(event, { seatsAvailable, isSoldOut: seatsAvailable === 0 });
  };

  server.use(
    loginOk(),
    http.get(`${API}/api/events`, () => HttpResponse.json({ data: events })),
    http.get(`${API}/api/events/search`, ({ request }) => {
      const q = new URL(request.url).searchParams.get('q')?.toLowerCase() ?? '';
      return HttpResponse.json({
        data: events.filter((event) => event.name.toLowerCase().includes(q)),
      });
    }),
    http.post(`${API}/api/events/:id/book`, async ({ params, request }) => {
      const event = byId(String(params.id));
      const { tickets } = (await request.json()) as { tickets: number };
      withSeats(event, -tickets);
      const booking: MyBooking = {
        id: `b-${bookings.length + 1}`,
        event: { id: event.id, code: event.code, name: event.name, startsAt: event.startsAt },
        tickets,
        unitPriceCents: event.priceCents,
        totalPriceCents: event.priceCents * tickets,
        status: 'confirmed',
        bookedAt: '2099-01-01T12:00:00.000Z',
        cancelledAt: null,
        canCancel: true,
      };
      bookings.unshift(booking);
      // POST /book answers without cancelledAt and canCancel.
      const created: Partial<MyBooking> = { ...booking };
      delete created.cancelledAt;
      delete created.canCancel;
      return HttpResponse.json(created, { status: 201 });
    }),
    http.get(`${API}/api/bookings/me`, () => HttpResponse.json({ data: bookings })),
    http.post(`${API}/api/bookings/:id/cancel`, ({ params }) => {
      const booking = bookings.find((b) => b.id === params.id)!;
      Object.assign(booking, {
        status: 'cancelled',
        cancelledAt: '2099-01-02T04:30:00.000Z',
        canCancel: false,
      });
      withSeats(byId(booking.event.id), booking.tickets);
      return HttpResponse.json(booking);
    }),
  );
}

describe('A customer journey', () => {
  it('logs in, searches, books, sees the booking, cancels it and gets the seats back', async () => {
    fakeApi([
      makeEvent({ name: 'Rock Night', priceCents: 150_000, seatsAvailable: 5 }),
      makeEvent({ name: 'Jazz Evening' }),
    ]);
    const { user, location } = renderApp('/login');

    await user.type(screen.getByLabelText('Email'), 'user@example.com');
    await user.type(screen.getByLabelText('Password'), 'pw-123456');
    await user.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { name: 'Upcoming events' })).toBeInTheDocument();
    expect(await screen.findByText('2 upcoming events')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'rock{Enter}');
    expect(await screen.findByText('1 event matches')).toBeInTheDocument();
    expect(location.current).toBe('/events?q=rock');

    await user.click(screen.getByRole('button', { name: 'Book tickets for Rock Night' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Add a ticket' }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Booked 2 tickets for Rock Night. Total ₹3,000.00.',
    );
    expect(await screen.findByText('3 seats left')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'View my bookings' }));
    const card = await screen.findByRole('article');
    expect(within(card).getByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();

    await user.click(within(card).getByRole('button', { name: 'Cancel booking for Rock Night' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel booking' }));
    expect(await screen.findByText('Cancelled 2 tickets for Rock Night.')).toBeInTheDocument();
    expect(await within(screen.getByRole('article')).findByText('Cancelled')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Events' }));
    expect(await screen.findByText('5 seats left')).toBeInTheDocument();
  }, 30_000); // A whole journey: on a slower PC this took 14.5 s of the 15 s default.
});
