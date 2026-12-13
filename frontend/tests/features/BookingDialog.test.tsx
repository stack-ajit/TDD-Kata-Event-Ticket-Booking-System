import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventItem } from '../../src/api/events';
import { API, USER, errorBody, saveSession } from '../helpers/fixtures';
import { makeEvent } from '../helpers/events';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

/** Serves the event list from a variable, so a test can change seats between loads. */
function serveEvents(initial: EventItem[]) {
  const state = { events: initial, loads: 0 };
  server.use(
    http.get(`${API}/api/events`, () => {
      state.loads++;
      return HttpResponse.json({ data: state.events });
    }),
  );
  return state;
}

const booking = (event: EventItem, tickets: number) => ({
  id: 'b0000000-0000-4000-8000-000000000001',
  event: { id: event.id, code: event.code, name: event.name, startsAt: event.startsAt },
  tickets,
  unitPriceCents: event.priceCents,
  totalPriceCents: event.priceCents * tickets,
  status: 'CONFIRMED',
  bookedAt: '2099-01-01T12:00:00.000Z',
});

async function openDialog(name = 'Rock Night') {
  const view = renderApp('/events');
  await view.user.click(await screen.findByRole('button', { name: `Book tickets for ${name}` }));
  return { ...view, dialog: screen.getByRole('dialog', { name: `Book tickets for ${name}` }) };
}

describe('Booking dialog', () => {
  beforeEach(() => saveSession({ token: 'token-user', user: USER }));

  it('opens for the chosen event with one ticket, its details and the total', async () => {
    serveEvents([makeEvent({ name: 'Rock Night', priceCents: 150_000, seatsAvailable: 5 })]);
    const { dialog } = await openDialog();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('NSCI Dome')).toBeInTheDocument();
    expect(within(dialog).getByText('Mon, 15 Jun 2099, 6:30 pm')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tickets')).toHaveValue('1');
    expect(within(dialog).getByLabelText('Tickets')).toHaveAccessibleDescription(
      'Up to 5 available.',
    );
    expect(within(dialog).getByText('Total: ₹1,500.00')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Tickets')).toHaveFocus();
  });

  it('updates the total as tickets change and keeps the count between 1 and the seats left', async () => {
    serveEvents([makeEvent({ name: 'Rock Night', priceCents: 150_050, seatsAvailable: 3 })]);
    const { user, dialog } = await openDialog();
    const less = within(dialog).getByRole('button', { name: 'Remove a ticket' });
    const more = within(dialog).getByRole('button', { name: 'Add a ticket' });

    expect(less).toBeDisabled();
    await user.click(more);
    await user.click(more);
    expect(within(dialog).getByLabelText('Tickets')).toHaveValue('3');
    expect(within(dialog).getByText('Total: ₹4,501.50')).toBeInTheDocument();
    expect(more).toBeDisabled();

    await user.click(less);
    expect(within(dialog).getByText('Total: ₹3,001.00')).toBeInTheDocument();
  });

  it('refuses a count that is not a whole number or is more than the seats left', async () => {
    serveEvents([makeEvent({ name: 'Rock Night', seatsAvailable: 3 })]);
    const { user, dialog } = await openDialog();
    const box = within(dialog).getByLabelText('Tickets');
    const confirm = within(dialog).getByRole('button', { name: 'Confirm booking' });

    await user.clear(box);
    await user.type(box, '1.5');
    expect(box).toHaveAccessibleDescription(
      'Enter a whole number of tickets, 1 or more. Up to 3 available.',
    );
    expect(confirm).toBeDisabled();

    await user.clear(box);
    await user.type(box, '4');
    expect(box).toHaveAccessibleDescription('Only 3 seats are available. Up to 3 available.');
    expect(confirm).toBeDisabled();
  });

  it('books, closes, confirms on the page and refreshes the seats left', async () => {
    const rock = makeEvent({ name: 'Rock Night', priceCents: 150_000, seatsAvailable: 5 });
    const events = serveEvents([rock]);
    let sent: unknown;
    server.use(
      http.post(`${API}/api/events/${rock.id}/book`, async ({ request }) => {
        sent = await request.json();
        await delay(20);
        events.events = [{ ...rock, seatsAvailable: 3 }];
        return HttpResponse.json(booking(rock, 2), { status: 201 });
      }),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Add a ticket' }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));
    expect(within(dialog).getByRole('button', { name: 'Booking…' })).toBeDisabled();

    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('Booked 2 tickets for Rock Night. Total ₹3,000.00.');
    expect(within(notice).getByRole('link', { name: 'View my bookings' })).toHaveAttribute(
      'href',
      '/bookings',
    );
    expect(sent).toEqual({ tickets: 2 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(await screen.findByText('3 seats left')).toBeInTheDocument();
  });

  it('on a seat conflict keeps the dialog open with the message and the new seat count', async () => {
    const rock = makeEvent({ name: 'Rock Night', seatsAvailable: 5 });
    const events = serveEvents([rock]);
    server.use(
      http.post(`${API}/api/events/${rock.id}/book`, () => {
        events.events = [{ ...rock, seatsAvailable: 1 }];
        return HttpResponse.json(errorBody('INSUFFICIENT_SEATS', 'Only 1 seat is available.'), {
          status: 409,
        });
      }),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Add a ticket' }));
    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Only 1 seat is available.');
    await waitFor(() =>
      expect(within(dialog).getByLabelText('Tickets')).toHaveAccessibleDescription(
        expect.stringContaining('Up to 1 available.'),
      ),
    );
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('when the event sells out meanwhile, says so and cannot confirm', async () => {
    const rock = makeEvent({ name: 'Rock Night', seatsAvailable: 2 });
    const events = serveEvents([rock]);
    server.use(
      http.post(`${API}/api/events/${rock.id}/book`, () => {
        events.events = [{ ...rock, seatsAvailable: 0, isSoldOut: true }];
        return HttpResponse.json(errorBody('INSUFFICIENT_SEATS', 'This event is sold out.'), {
          status: 409,
        });
      }),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Confirm booking' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('This event is sold out.');
    await waitFor(() =>
      expect(within(dialog).getByRole('button', { name: 'Confirm booking' })).toBeDisabled(),
    );
  });

  it('closes on Escape and on Cancel without booking, and gives focus back to Book', async () => {
    serveEvents([makeEvent({ name: 'Rock Night' })]);
    const { user } = await openDialog();
    const book = screen.getByRole('button', { name: 'Book tickets for Rock Night' });

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(book).toHaveFocus();

    await user.click(book);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(book).toHaveFocus();
  });

  it('keeps Tab and Shift+Tab inside the dialog', async () => {
    serveEvents([makeEvent({ name: 'Rock Night', seatsAvailable: 5 })]);
    const { user, dialog } = await openDialog();
    const box = within(dialog).getByLabelText('Tickets');
    const confirm = within(dialog).getByRole('button', { name: 'Confirm booking' });

    confirm.focus();
    await user.tab();
    expect(box).toHaveFocus();

    await user.tab({ shift: true });
    expect(confirm).toHaveFocus();
  });
});
