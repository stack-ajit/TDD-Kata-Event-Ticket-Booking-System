import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventItem } from '../../src/api/events';
import { ADMIN, API, errorBody, saveSession } from '../helpers/fixtures';
import { makeEvent } from '../helpers/events';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

type User = ReturnType<typeof renderApp>['user'];

const field = (label: string) => screen.getByLabelText(label);

async function fillCreateForm(user: User) {
  await user.type(field('Code'), 'rock-2099');
  await user.type(field('Name'), 'Rock Night');
  await user.type(field('Venue'), 'NSCI Dome');
  await user.selectOptions(field('Category'), 'Concert');
  await user.type(field('Start date and time'), '2099-06-15T18:30');
  await user.type(field('Price (₹)'), '1,500');
  await user.type(field('Seats'), '120');
}

/** POST /api/events that records the body and answers with the created event. */
function acceptCreate(created: EventItem) {
  const sent: unknown[] = [];
  server.use(
    http.post(`${API}/api/events`, async ({ request }) => {
      sent.push(await request.json());
      await delay(20);
      return HttpResponse.json(created, { status: 201 });
    }),
  );
  return sent;
}

describe('Creating an event', () => {
  beforeEach(() => saveSession({ token: 'token-admin', user: ADMIN }));

  it('has a labelled form with the rules as hints, and a way back', async () => {
    const { user } = renderApp('/admin');
    await user.click(await screen.findByRole('link', { name: 'New event' }));

    expect(await screen.findByRole('heading', { name: 'New event' })).toBeInTheDocument();
    expect(field('Code')).toHaveAccessibleDescription(
      '3 to 32 letters, digits or hyphens, e.g. ROCK-2099.',
    );
    expect(field('Start date and time')).toHaveAccessibleDescription('In your local time.');
    expect(field('Price (₹)')).toHaveAccessibleDescription(
      'Up to ₹1,00,000. Use 0 for a free event.',
    );
    expect(field('Seats')).toHaveAccessibleDescription('0 to 1,00,000.');
    expect(screen.getByRole('link', { name: 'Cancel' })).toHaveAttribute('href', '/admin');
  });

  it('shows every problem beside its box, focuses the first, and sends nothing', async () => {
    let posted = false;
    server.use(
      http.post(`${API}/api/events`, () => {
        posted = true;
        return HttpResponse.json({});
      }),
    );
    const { user } = renderApp('/admin/events/new');

    await user.type(await screen.findByLabelText('Name'), 'Rock Night');
    await user.type(field('Price (₹)'), '200000');
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(field('Code')).toHaveAccessibleDescription(
      'Code is required. 3 to 32 letters, digits or hyphens, e.g. ROCK-2099.',
    );
    expect(field('Code')).toHaveFocus();
    expect(field('Name')).not.toHaveAttribute('aria-invalid');
    expect(field('Venue')).toHaveAccessibleDescription('Venue is required.');
    expect(field('Category')).toHaveAccessibleDescription('Choose a category.');
    expect(field('Price (₹)')).toHaveAccessibleDescription(
      'Price must be at most ₹1,00,000.00. Up to ₹1,00,000. Use 0 for a free event.',
    );
    expect(field('Seats')).toHaveAttribute('aria-invalid', 'true');
    expect(posted).toBe(false);
  });

  it('creates the event and goes back to the list with a confirmation', async () => {
    const created = makeEvent({ code: 'ROCK-2099', name: 'Rock Night' });
    const sent = acceptCreate(created);
    let listed: EventItem[] = [];
    server.use(http.get(`${API}/api/events`, () => HttpResponse.json({ data: listed })));
    const { user, location } = renderApp('/admin/events/new');
    await screen.findByRole('heading', { name: 'New event' });

    await fillCreateForm(user);
    listed = [created];
    await user.click(screen.getByRole('button', { name: 'Create event' }));
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled();

    expect(await screen.findByRole('status')).toHaveTextContent('Created Rock Night (ROCK-2099).');
    expect(location.current).toBe('/admin');
    expect(sent).toEqual([
      {
        code: 'ROCK-2099',
        name: 'Rock Night',
        venue: 'NSCI Dome',
        category: 'concert',
        startsAt: '2099-06-15T18:30:00+05:30',
        priceCents: 150_000,
        seatsAvailable: 120,
      },
    ]);
    const table = await screen.findByRole('table', { name: 'Upcoming events' });
    expect(within(table).getByText('Rock Night')).toBeInTheDocument();
  });

  it('shows the confirmation once: it is not kept in history to reappear on reload', async () => {
    const created = makeEvent({ code: 'ROCK-2099', name: 'Rock Night' });
    acceptCreate(created);
    const { user, location } = renderApp('/admin/events/new');
    await screen.findByRole('heading', { name: 'New event' });

    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Created Rock Night (ROCK-2099).');
    await waitFor(() => expect(location.state).toBeNull());
    expect(screen.getByRole('status')).toHaveTextContent('Created Rock Night (ROCK-2099).');
  });

  it('puts a taken code under Code and stays on the form', async () => {
    server.use(
      http.post(`${API}/api/events`, () =>
        HttpResponse.json(errorBody('EVENT_CODE_TAKEN', 'Another event already uses this code.'), {
          status: 409,
        }),
      ),
    );
    const { user, location } = renderApp('/admin/events/new');
    await screen.findByRole('heading', { name: 'New event' });

    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Another event already uses this code.')).toBeInTheDocument();
    expect(field('Code')).toHaveAttribute('aria-invalid', 'true');
    expect(field('Code')).toHaveFocus();
    expect(location.current).toBe('/admin/events/new');
    expect(field('Name')).toHaveValue('Rock Night');
  });

  it('puts the API’s field errors beside the matching boxes', async () => {
    server.use(
      http.post(`${API}/api/events`, () =>
        HttpResponse.json(
          errorBody('VALIDATION_ERROR', 'Some fields are invalid.', [
            { field: 'startsAt', message: 'Start time must be in the future.' },
          ]),
          { status: 400 },
        ),
      ),
    );
    const { user } = renderApp('/admin/events/new');
    await screen.findByRole('heading', { name: 'New event' });

    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByText('Start time must be in the future.')).toBeInTheDocument();
    expect(field('Start date and time')).toHaveAttribute('aria-invalid', 'true');
  });

  it('shows other server errors in an alert', async () => {
    server.use(
      http.post(`${API}/api/events`, () =>
        HttpResponse.json(errorBody('FORBIDDEN', 'You do not have permission to do this.'), {
          status: 403,
        }),
      ),
    );
    const { user } = renderApp('/admin/events/new');
    await screen.findByRole('heading', { name: 'New event' });

    await fillCreateForm(user);
    await user.click(screen.getByRole('button', { name: 'Create event' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'You do not have permission to do this.',
    );
    expect(screen.getByRole('button', { name: 'Create event' })).toBeEnabled();
  });
});

describe('Editing an event', () => {
  beforeEach(() => saveSession({ token: 'token-admin', user: ADMIN }));

  const rock = () =>
    makeEvent({
      code: 'ROCK-2099',
      name: 'Rock Night',
      venue: 'NSCI Dome',
      category: 'concert',
      startsAt: '2099-06-15T13:00:00.000Z',
      priceCents: 150_000,
      seatsAvailable: 118,
    });

  it('opens from the list with every field filled in and seats read-only', async () => {
    const event = rock();
    server.use(http.get(`${API}/api/events`, () => HttpResponse.json({ data: [event] })));
    const { user, location } = renderApp('/admin');

    await user.click(await screen.findByRole('link', { name: 'Edit Rock Night' }));

    expect(await screen.findByRole('heading', { name: 'Edit Rock Night' })).toBeInTheDocument();
    expect(location.current).toBe(`/admin/events/${event.id}/edit`);
    expect(field('Code')).toHaveValue('ROCK-2099');
    expect(field('Name')).toHaveValue('Rock Night');
    expect(field('Venue')).toHaveValue('NSCI Dome');
    expect(field('Category')).toHaveValue('concert');
    expect(field('Start date and time')).toHaveValue('2099-06-15T18:30');
    expect(field('Price (₹)')).toHaveValue('1500');
    expect(field('Seats')).toHaveValue('118');
    expect(field('Seats')).toHaveAttribute('readonly');
    expect(field('Seats')).toHaveAccessibleDescription(
      "Seats can't be changed here. Use Add seats on the events list.",
    );

    await user.type(field('Seats'), '5');
    expect(field('Seats')).toHaveValue('118');
  });

  it('saves the changes without seats and goes back to the list with a confirmation', async () => {
    const event = rock();
    let listed = [event];
    let sent: unknown;
    server.use(
      http.get(`${API}/api/events`, () => HttpResponse.json({ data: listed })),
      http.put(`${API}/api/events/${event.id}`, async ({ request }) => {
        sent = await request.json();
        const updated = { ...event, name: 'Rock Night Live', priceCents: 175_000 };
        listed = [updated];
        return HttpResponse.json(updated);
      }),
    );
    const { user, location } = renderApp(`/admin/events/${event.id}/edit`);
    await screen.findByRole('heading', { name: 'Edit Rock Night' });

    await user.clear(field('Name'));
    await user.type(field('Name'), 'Rock Night Live');
    await user.clear(field('Price (₹)'));
    await user.type(field('Price (₹)'), '1750');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Saved Rock Night Live (ROCK-2099).',
    );
    expect(location.current).toBe('/admin');
    expect(sent).toEqual({
      code: 'ROCK-2099',
      name: 'Rock Night Live',
      venue: 'NSCI Dome',
      category: 'concert',
      startsAt: '2099-06-15T18:30:00+05:30',
      priceCents: 175_000,
    });
    expect(await screen.findByText('₹1,750.00')).toBeInTheDocument();
  });

  it('puts a taken code under Code', async () => {
    const event = rock();
    server.use(
      http.get(`${API}/api/events`, () => HttpResponse.json({ data: [event] })),
      http.put(`${API}/api/events/${event.id}`, () =>
        HttpResponse.json(errorBody('EVENT_CODE_TAKEN', 'Another event already uses this code.'), {
          status: 409,
        }),
      ),
    );
    const { user } = renderApp(`/admin/events/${event.id}/edit`);
    await screen.findByRole('heading', { name: 'Edit Rock Night' });

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Another event already uses this code.')).toBeInTheDocument();
    expect(field('Code')).toHaveFocus();
  });

  it('says so when the event was deleted while editing', async () => {
    const event = rock();
    server.use(
      http.get(`${API}/api/events`, () => HttpResponse.json({ data: [event] })),
      http.put(`${API}/api/events/${event.id}`, () =>
        HttpResponse.json(errorBody('NOT_FOUND', 'Event not found.'), { status: 404 }),
      ),
    );
    const { user } = renderApp(`/admin/events/${event.id}/edit`);
    await screen.findByRole('heading', { name: 'Edit Rock Night' });

    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Event not found.');
  });

  it('explains when the event is not in the upcoming list', async () => {
    server.use(http.get(`${API}/api/events`, () => HttpResponse.json({ data: [] })));
    renderApp('/admin/events/00000000-0000-4000-8000-999999999999/edit');

    expect(
      await screen.findByText(
        'This event was not found. It may have been deleted or already started.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to events' })).toHaveAttribute('href', '/admin');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows a loading message, then an error with Retry if the events cannot be loaded', async () => {
    const event = rock();
    let calls = 0;
    server.use(
      http.get(`${API}/api/events`, async () => {
        calls++;
        await delay(20);
        return calls === 1
          ? HttpResponse.json(errorBody('INTERNAL_ERROR', 'Something went wrong.'), { status: 500 })
          : HttpResponse.json({ data: [event] });
      }),
    );
    const { user } = renderApp(`/admin/events/${event.id}/edit`);

    expect(screen.getByRole('status')).toHaveTextContent('Loading event…');
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Edit Rock Night' })).toBeInTheDocument();
  });
});
