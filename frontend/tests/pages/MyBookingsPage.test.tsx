import { screen, within } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { MyBooking } from '../../src/api/bookings';
import { API, USER, errorBody, saveSession } from '../helpers/fixtures';
import { makeBooking } from '../helpers/bookings';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

function serveBookings(initial: MyBooking[]) {
  const state = { bookings: initial, loads: 0 };
  server.use(
    http.get(`${API}/api/bookings/me`, () => {
      state.loads++;
      return HttpResponse.json({ data: state.bookings });
    }),
  );
  return state;
}

const rockNight = (overrides: Partial<MyBooking> = {}) => {
  const base = makeBooking();
  return makeBooking({ ...base, event: { ...base.event, name: 'Rock Night' }, ...overrides });
};

describe('My bookings page', () => {
  beforeEach(() => saveSession({ token: 'token-user', user: USER }));

  it('shows a loading message, then each booking with its status, tickets, prices and times', async () => {
    server.use(
      http.get(`${API}/api/bookings/me`, async () => {
        await delay(30);
        return HttpResponse.json({
          data: [
            rockNight(),
            makeBooking({
              event: { ...makeBooking().event, name: 'Jazz Evening' },
              tickets: 1,
              unitPriceCents: 99_950,
              totalPriceCents: 99_950,
              status: 'cancelled',
              cancelledAt: '2099-01-02T04:30:00.000Z',
              canCancel: false,
            }),
          ],
        });
      }),
    );
    renderApp('/bookings');

    expect(screen.getByRole('status')).toHaveTextContent('Loading your bookings…');
    const list = await screen.findByRole('list', { name: 'Your bookings' });
    const [rock, jazz] = within(list).getAllByRole('article');

    const r = within(rock as HTMLElement);
    expect(r.getByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(r.getByText('Mon, 15 Jun 2099, 6:30 pm')).toBeInTheDocument();
    expect(r.getByText('Confirmed')).toBeInTheDocument();
    expect(r.getByText('2 tickets')).toBeInTheDocument();
    expect(r.getByText('₹1,500.00')).toBeInTheDocument();
    expect(r.getByText('₹3,000.00')).toBeInTheDocument();
    expect(r.getByText('Booked Thu, 1 Jan 2099, 5:30 pm')).toBeInTheDocument();
    expect(r.getByRole('button', { name: 'Cancel booking for Rock Night' })).toBeEnabled();

    const j = within(jazz as HTMLElement);
    expect(j.getByText('Cancelled')).toBeInTheDocument();
    expect(j.getByText('1 ticket')).toBeInTheDocument();
    expect(j.getAllByText('₹999.50')).toHaveLength(2);
    expect(j.getByText('Cancelled Fri, 2 Jan 2099, 10:00 am')).toBeInTheDocument();
    expect(j.queryByRole('button')).not.toBeInTheDocument();
  });

  it('hides Cancel when the API says the booking cannot be cancelled (event started)', async () => {
    serveBookings([rockNight({ canCancel: false })]);
    renderApp('/bookings');

    const card = await screen.findByRole('article');
    expect(within(card).getByText('Confirmed')).toBeInTheDocument();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
  });

  it('shows an empty state with a link to the events', async () => {
    serveBookings([]);
    renderApp('/bookings');

    expect(await screen.findByText('You have no bookings yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse events' })).toHaveAttribute('href', '/events');
  });

  it('shows the error and a Retry button that loads again', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/api/bookings/me`, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorBody('INTERNAL_ERROR', 'Something went wrong.'), { status: 500 })
          : HttpResponse.json({ data: [rockNight()] });
      }),
    );
    const { user } = renderApp('/bookings');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
  });
});

describe('Cancelling a booking', () => {
  beforeEach(() => saveSession({ token: 'token-user', user: USER }));

  async function openConfirm(booking: MyBooking) {
    const view = renderApp('/bookings');
    const button = await screen.findByRole('button', {
      name: `Cancel booking for ${booking.event.name}`,
    });
    await view.user.click(button);
    return {
      ...view,
      button,
      dialog: screen.getByRole('dialog', { name: 'Cancel this booking?' }),
    };
  }

  it('asks first, naming the tickets and the event, and warns it cannot be undone', async () => {
    const booking = rockNight({ tickets: 2 });
    serveBookings([booking]);
    let posted = false;
    server.use(
      http.post(`${API}/api/bookings/${booking.id}/cancel`, () => {
        posted = true;
        return HttpResponse.json({});
      }),
    );
    const { user, button, dialog } = await openConfirm(booking);

    expect(dialog).toHaveTextContent('Cancel 2 tickets for Rock Night?');
    expect(dialog).toHaveTextContent('This cannot be undone.');
    expect(within(dialog).getByRole('button', { name: 'Keep booking' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Keep booking' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(posted).toBe(false);
  });

  it('says "1 ticket" for a single ticket', async () => {
    const booking = rockNight({ tickets: 1, totalPriceCents: 150_000 });
    serveBookings([booking]);
    const { dialog } = await openConfirm(booking);

    expect(dialog).toHaveTextContent('Cancel 1 ticket for Rock Night?');
  });

  it('cancels on confirm, shows it as cancelled and refreshes the list', async () => {
    const booking = rockNight();
    const state = serveBookings([booking]);
    const cancelled = {
      ...booking,
      status: 'cancelled' as const,
      cancelledAt: '2099-01-02T04:30:00.000Z',
      canCancel: false,
    };
    server.use(
      http.post(`${API}/api/bookings/${booking.id}/cancel`, async () => {
        await delay(20);
        state.bookings = [cancelled];
        return HttpResponse.json(cancelled);
      }),
    );
    const { user, dialog } = await openConfirm(booking);
    const loadsBefore = state.loads;

    await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel booking' }));
    expect(within(dialog).getByRole('button', { name: 'Cancelling…' })).toBeDisabled();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Cancelled 2 tickets for Rock Night.',
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const card = screen.getByRole('article');
    expect(within(card).getByText('Cancelled')).toBeInTheDocument();
    expect(within(card).queryByRole('button')).not.toBeInTheDocument();
    expect(state.loads).toBeGreaterThan(loadsBefore);
  });

  it('shows the server message if cancelling fails, and reloads the list', async () => {
    const booking = rockNight();
    const state = serveBookings([booking]);
    server.use(
      http.post(`${API}/api/bookings/${booking.id}/cancel`, () => {
        state.bookings = [{ ...booking, canCancel: false }];
        return HttpResponse.json(errorBody('EVENT_STARTED', 'This event has already started.'), {
          status: 409,
        });
      }),
    );
    const { user, dialog } = await openConfirm(booking);
    const loadsBefore = state.loads;

    await user.click(within(dialog).getByRole('button', { name: 'Yes, cancel booking' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This event has already started.',
    );
    expect(state.loads).toBeGreaterThan(loadsBefore);
  });
});
