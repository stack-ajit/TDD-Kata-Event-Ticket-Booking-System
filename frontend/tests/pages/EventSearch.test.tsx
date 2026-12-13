import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { API, USER, errorBody, saveSession } from '../helpers/fixtures';
import type { EventItem } from '../../src/api/events';
import { makeEvent } from '../helpers/events';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

/** Records each request to the event endpoints as "path?query". */
function recordRequests() {
  const seen: string[] = [];
  const record = (request: Request, body: { data: EventItem[] }) => {
    const url = new URL(request.url);
    seen.push(url.pathname + url.search);
    return HttpResponse.json(body);
  };
  server.use(
    http.get(`${API}/api/events`, ({ request }) =>
      record(request, { data: [makeEvent({ name: 'Everything' })] }),
    ),
    http.get(`${API}/api/events/search`, ({ request }) =>
      record(request, { data: [makeEvent({ name: 'Rock Night' })] }),
    ),
  );
  return seen;
}

const field = (name: string) => screen.getByLabelText(name);

describe('Searching and filtering events', () => {
  beforeEach(() => saveSession({ token: 'token-user', user: USER }));

  it('sends nothing while typing and searches with every filter when Search is pressed', async () => {
    const seen = recordRequests();
    const { user, location } = renderApp('/events');
    await screen.findByRole('heading', { name: 'Everything' });

    await user.type(field('Name'), 'rock');
    await user.type(field('Venue'), 'Hall A');
    await user.selectOptions(field('Category'), 'Concert');
    await user.type(field('From date'), '2099-06-15');
    await user.type(field('To date'), '2099-06-20');
    await user.type(field('Min price (₹)'), '1,500');
    await user.type(field('Max price (₹)'), '2500.5');
    expect(seen).toEqual(['/api/events']);

    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    const sent = new URL(`http://x${seen.at(-1)}`);
    expect(sent.pathname).toBe('/api/events/search');
    expect(Object.fromEntries(sent.searchParams)).toEqual({
      q: 'rock',
      venue: 'Hall A',
      category: 'concert',
      // Midnight and the last millisecond of each day in India (UTC+5:30).
      from: '2099-06-14T18:30:00.000Z',
      to: '2099-06-20T18:29:59.999Z',
      minPrice: '150000',
      maxPrice: '250050',
    });
    expect(location.current).toBe(
      '/events?q=rock&venue=Hall+A&category=concert&from=2099-06-15&to=2099-06-20&min=1500&max=2500.5',
    );
  });

  it('searches when Enter is pressed in a box, sending only the filled filters', async () => {
    const seen = recordRequests();
    const { user } = renderApp('/events');
    await screen.findByRole('heading', { name: 'Everything' });

    await user.type(field('Name'), '  rock  {Enter}');

    await screen.findByRole('heading', { name: 'Rock Night' });
    expect(seen.at(-1)).toBe('/api/events/search?q=rock');
  });

  it('fills the boxes from the URL and searches straight away', async () => {
    const seen = recordRequests();
    renderApp('/events?q=rock&category=sports&from=2099-06-15&max=2000');

    await screen.findByRole('heading', { name: 'Rock Night' });
    expect(field('Name')).toHaveValue('rock');
    expect(field('Category')).toHaveValue('sports');
    expect(field('From date')).toHaveValue('2099-06-15');
    expect(field('Max price (₹)')).toHaveValue('2000');
    expect(seen).toEqual([
      '/api/events/search?q=rock&category=sports&from=2099-06-14T18%3A30%3A00.000Z&maxPrice=200000',
    ]);
  });

  it('lists every event again when the boxes are emptied and Search is pressed', async () => {
    const seen = recordRequests();
    const { user, location } = renderApp('/events?q=rock');
    await screen.findByRole('heading', { name: 'Rock Night' });

    await user.clear(field('Name'));
    await user.click(screen.getByRole('button', { name: 'Search' }));

    await screen.findByRole('heading', { name: 'Everything' });
    expect(seen.at(-1)).toBe('/api/events');
    expect(location.current).toBe('/events');
  });

  it('Clear empties every box and the URL and lists every event', async () => {
    const seen = recordRequests();
    const { user, location } = renderApp('/events?q=rock&venue=Hall&min=100&to=2099-06-20');
    await screen.findByRole('heading', { name: 'Rock Night' });

    await user.click(screen.getByRole('button', { name: 'Clear' }));

    await screen.findByRole('heading', { name: 'Everything' });
    expect(field('Name')).toHaveValue('');
    expect(field('Venue')).toHaveValue('');
    expect(field('Min price (₹)')).toHaveValue('');
    expect(field('To date')).toHaveValue('');
    expect(location.current).toBe('/events');
    expect(seen.at(-1)).toBe('/api/events');
  });

  it('rejects an amount that is not in rupees without calling the API', async () => {
    const seen = recordRequests();
    const { user, location } = renderApp('/events');
    await screen.findByRole('heading', { name: 'Everything' });

    await user.type(field('Min price (₹)'), '12.345');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(field('Min price (₹)')).toHaveAccessibleDescription(
      'Enter an amount in rupees, like 1500 or 1500.50.',
    );
    expect(field('Min price (₹)')).toHaveAttribute('aria-invalid', 'true');
    expect(seen).toEqual(['/api/events']);
    expect(location.current).toBe('/events');
  });

  it('rejects reversed price and date ranges without calling the API', async () => {
    const seen = recordRequests();
    const { user } = renderApp('/events');
    await screen.findByRole('heading', { name: 'Everything' });

    await user.type(field('Min price (₹)'), '2000');
    await user.type(field('Max price (₹)'), '1000');
    await user.type(field('From date'), '2099-06-20');
    await user.type(field('To date'), '2099-06-15');
    await user.click(screen.getByRole('button', { name: 'Search' }));

    expect(field('Max price (₹)')).toHaveAccessibleDescription(
      'Max price must be at least the min price.',
    );
    expect(field('To date')).toHaveAccessibleDescription(
      'To date must be on or after the from date.',
    );
    expect(seen).toEqual(['/api/events']);
  });

  it('shows filter errors for bad values in the URL instead of searching', async () => {
    const seen = recordRequests();
    renderApp('/events?min=abc');

    expect(await screen.findByLabelText('Min price (₹)')).toHaveAccessibleDescription(
      'Enter an amount in rupees, like 1500 or 1500.50.',
    );
    expect(screen.getByText('Fix the highlighted filters to search.')).toBeInTheDocument();
    expect(seen).toEqual([]);
  });

  it('shows the server message when the API rejects a search', async () => {
    server.use(
      http.get(`${API}/api/events/search`, () =>
        HttpResponse.json(
          errorBody('VALIDATION_ERROR', 'Some fields are invalid.', [
            { field: 'q', message: 'Must be at most 100 characters.' },
          ]),
          { status: 400 },
        ),
      ),
    );
    renderApp('/events?q=rock');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Some fields are invalid.');
    expect(alert).toHaveTextContent('Name: Must be at most 100 characters.');
  });

  it('says so when no event matches, and Clear from there lists everything', async () => {
    server.use(http.get(`${API}/api/events/search`, () => HttpResponse.json({ data: [] })));
    const { user } = renderApp('/events?venue=Nowhere');

    const empty = await screen.findByText('No events match these filters.');
    expect(screen.queryByRole('list', { name: 'Events' })).not.toBeInTheDocument();

    server.use(
      http.get(`${API}/api/events`, () =>
        HttpResponse.json({ data: [makeEvent({ name: 'Everything' })] }),
      ),
    );
    await user.click(
      within(empty.parentElement as HTMLElement).getByRole('button', { name: 'Clear filters' }),
    );
    expect(await screen.findByRole('heading', { name: 'Everything' })).toBeInTheDocument();
  });
});
