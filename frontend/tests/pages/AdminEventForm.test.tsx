import { screen, within } from '@testing-library/react';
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
