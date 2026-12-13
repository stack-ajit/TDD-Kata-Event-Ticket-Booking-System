import { act, screen, within } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventItem } from '../../src/api/events';
import { ADMIN, API, errorBody, saveSession } from '../helpers/fixtures';
import { makeEvent } from '../helpers/events';
import { renderApp } from '../helpers/render';
import { setViewportWidth } from '../helpers/viewport';
import { server } from '../msw/server';

const listOf = (...events: EventItem[]) =>
  http.get(`${API}/api/events`, () => HttpResponse.json({ data: events }));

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

describe('Admin events page', () => {
  beforeEach(() => saveSession({ token: 'token-admin', user: ADMIN }));

  it('shows a loading message, then a table of upcoming events with their details', async () => {
    server.use(
      http.get(`${API}/api/events`, async () => {
        await delay(30);
        return HttpResponse.json({
          data: [rock(), makeEvent({ name: 'Cricket Final', seatsAvailable: 0, isSoldOut: true })],
        });
      }),
    );
    renderApp('/admin');

    expect(screen.getByRole('status')).toHaveTextContent('Loading events…');
    const table = await screen.findByRole('table', { name: 'Upcoming events' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((th) => th.textContent),
    ).toEqual(['Code', 'Event', 'Category', 'Starts', 'Price', 'Seats left', 'Status', 'Actions']);

    const [, first, second] = within(table).getAllByRole('row');
    const cells = within(first as HTMLElement)
      .getAllByRole('cell')
      .map((td) => td.textContent);
    expect(cells.slice(0, 7)).toEqual([
      'ROCK-2099',
      'Rock NightNSCI Dome',
      'Concert',
      'Mon, 15 Jun 2099, 6:30 pm',
      '₹1,500.00',
      '118',
      'On sale',
    ]);
    expect(within(second as HTMLElement).getByText('Sold out')).toBeInTheDocument();
  });

  it('links to the new-event page and to each event’s edit page, with add-seats and delete buttons', async () => {
    const event = rock();
    server.use(listOf(event));
    renderApp('/admin');

    const row = (await screen.findAllByRole('row'))[1] as HTMLElement;
    expect(screen.getByRole('link', { name: 'New event' })).toHaveAttribute(
      'href',
      '/admin/events/new',
    );
    expect(within(row).getByRole('link', { name: 'Edit Rock Night' })).toHaveAttribute(
      'href',
      `/admin/events/${event.id}/edit`,
    );
    expect(within(row).getByRole('button', { name: 'Add seats to Rock Night' })).toBeEnabled();
    expect(within(row).getByRole('button', { name: 'Delete Rock Night' })).toBeEnabled();
  });

  it('shows an empty state with a way to create the first event', async () => {
    server.use(listOf());
    renderApp('/admin');

    expect(await screen.findByText('No upcoming events.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'New event' })).toBeInTheDocument();
  });

  it('shows the error and a Retry button that loads again', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/api/events`, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorBody('INTERNAL_ERROR', 'Something went wrong.'), { status: 500 })
          : HttpResponse.json({ data: [rock()] });
      }),
    );
    const { user } = renderApp('/admin');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('table', { name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('shows cards instead of a table on a phone-sized screen, with the same details and actions', async () => {
    setViewportWidth(390);
    const event = rock();
    server.use(listOf(event));
    renderApp('/admin');

    const list = await screen.findByRole('list', { name: 'Upcoming events' });
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    const card = within(list).getByRole('article', { name: 'Rock Night' });
    const c = within(card);
    for (const text of [
      'ROCK-2099',
      'NSCI Dome',
      'Concert',
      'Mon, 15 Jun 2099, 6:30 pm',
      '₹1,500.00',
      'On sale',
    ])
      expect(c.getByText(text)).toBeInTheDocument();
    expect(c.getByText('118 seats left')).toBeInTheDocument();
    expect(c.getByRole('link', { name: 'Edit Rock Night' })).toHaveAttribute(
      'href',
      `/admin/events/${event.id}/edit`,
    );
    expect(c.getByRole('button', { name: 'Add seats to Rock Night' })).toBeInTheDocument();
    expect(c.getByRole('button', { name: 'Delete Rock Night' })).toBeInTheDocument();
  });

  it('switches between table and cards when the screen is resized', async () => {
    server.use(listOf(rock()));
    renderApp('/admin');
    await screen.findByRole('table', { name: 'Upcoming events' });

    act(() => setViewportWidth(500));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Upcoming events' })).toBeInTheDocument();

    act(() => setViewportWidth(1024));
    expect(screen.getByRole('table', { name: 'Upcoming events' })).toBeInTheDocument();
  });
});
