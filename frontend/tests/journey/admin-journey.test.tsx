import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import type { EventItem } from '../../src/api/events';
import { ADMIN, API, USER, errorBody } from '../helpers/fixtures';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

/** A small in-memory API with seats, bookings and the admin rules. */
function fakeApi() {
  const events: EventItem[] = [];
  const bookedEventIds = new Set<string>();
  const find = (id: unknown) => events.find((event) => event.id === id)!;

  server.use(
    http.post(`${API}/api/auth/login`, async ({ request }) => {
      const { email } = (await request.json()) as { email: string };
      const user = email === ADMIN.email ? ADMIN : USER;
      return HttpResponse.json({ user, token: `token-${user.role}` });
    }),
    http.get(`${API}/api/events`, () => HttpResponse.json({ data: events })),
    http.post(`${API}/api/events`, async ({ request }) => {
      const body = (await request.json()) as Omit<EventItem, 'id' | 'isSoldOut' | 'hasStarted'>;
      const event: EventItem = {
        ...body,
        id: '00000000-0000-4000-8000-00000000a001',
        startsAt: new Date(body.startsAt).toISOString(),
        isSoldOut: body.seatsAvailable === 0,
        hasStarted: false,
      };
      events.push(event);
      return HttpResponse.json(event, { status: 201 });
    }),
    http.post(`${API}/api/events/:id/book`, async ({ params, request }) => {
      const event = find(params.id);
      const { tickets } = (await request.json()) as { tickets: number };
      Object.assign(event, {
        seatsAvailable: event.seatsAvailable - tickets,
        isSoldOut: event.seatsAvailable - tickets === 0,
      });
      bookedEventIds.add(event.id);
      return HttpResponse.json(
        {
          id: 'b-1',
          event: { id: event.id, code: event.code, name: event.name, startsAt: event.startsAt },
          tickets,
          unitPriceCents: event.priceCents,
          totalPriceCents: event.priceCents * tickets,
          status: 'confirmed',
          bookedAt: '2099-01-01T12:00:00.000Z',
        },
        { status: 201 },
      );
    }),
    http.delete(`${API}/api/events/:id`, ({ params }) =>
      bookedEventIds.has(String(params.id))
        ? HttpResponse.json(
            errorBody('EVENT_HAS_BOOKINGS', 'This event has bookings and cannot be deleted.'),
            { status: 409 },
          )
        : new HttpResponse(null, { status: 204 }),
    ),
    http.post(`${API}/api/events/:id/add-seats`, async ({ params, request }) => {
      const event = find(params.id);
      const { seats } = (await request.json()) as { seats: number };
      Object.assign(event, { seatsAvailable: event.seatsAvailable + seats, isSoldOut: false });
      return HttpResponse.json(event);
    }),
  );
}

type User = ReturnType<typeof renderApp>['user'];

async function logIn(user: User, email: string) {
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), 'pw-123456');
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  await screen.findByRole('heading', { name: 'Upcoming events' });
}

async function logOut(user: User) {
  await user.click(screen.getByRole('button', { name: 'Log out' }));
  await screen.findByRole('heading', { name: 'Log in' });
}

describe('An admin and a customer', () => {
  it('admin creates an event, a customer books it out, delete is refused, added seats reach the customer', async () => {
    fakeApi();
    const { user } = renderApp('/login');

    // Admin creates a 2-seat event.
    await logIn(user, ADMIN.email);
    await user.click(screen.getByRole('link', { name: 'Admin' }));
    await user.click(await screen.findByRole('link', { name: 'New event' }));
    await user.type(await screen.findByLabelText('Code'), 'gig-2099');
    await user.type(screen.getByLabelText('Name'), 'Indie Gig');
    await user.type(screen.getByLabelText('Venue'), 'Blue Frog');
    await user.selectOptions(screen.getByLabelText('Category'), 'Concert');
    await user.type(screen.getByLabelText('Start date and time'), '2099-06-15T18:30');
    await user.type(screen.getByLabelText('Price (₹)'), '500');
    await user.type(screen.getByLabelText('Seats'), '2');
    await user.click(screen.getByRole('button', { name: 'Create event' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Created Indie Gig (GIG-2099).');
    await logOut(user);

    // A customer books both seats.
    await logIn(user, USER.email);
    await user.click(await screen.findByRole('button', { name: 'Book tickets for Indie Gig' }));
    await user.click(screen.getByRole('button', { name: 'Add a ticket' }));
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Booked 2 tickets for Indie Gig.');
    const card = screen.getByRole('article', { name: 'Indie Gig' });
    expect(await within(card).findByText('No seats left')).toBeInTheDocument();
    await logOut(user);

    // The admin cannot delete it, and adds 10 seats instead.
    await logIn(user, ADMIN.email);
    await user.click(screen.getByRole('link', { name: 'Admin' }));
    await user.click(await screen.findByRole('button', { name: 'Delete Indie Gig' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete event' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This event has bookings and cannot be deleted.',
    );
    await user.click(screen.getByRole('button', { name: 'Keep event' }));
    await user.click(screen.getByRole('button', { name: 'Add seats to Indie Gig' }));
    await user.type(screen.getByLabelText('Seats to add'), '10');
    await user.click(screen.getByRole('button', { name: 'Add seats' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Added 10 seats to Indie Gig. 10 seats left now.',
    );
    await logOut(user);

    // The customer sees the new seats and can book again.
    await logIn(user, USER.email);
    const again = await screen.findByRole('article', { name: 'Indie Gig' });
    expect(within(again).getByText('10 seats left')).toBeInTheDocument();
    expect(within(again).getByRole('button', { name: 'Book tickets for Indie Gig' })).toBeEnabled();
  }, 30_000); // A whole journey: on a slower PC this took 14.5 s of the 15 s default.
});
