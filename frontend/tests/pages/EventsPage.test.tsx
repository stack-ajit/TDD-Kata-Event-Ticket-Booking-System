import { screen, within } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { API, USER, errorBody, saveSession } from '../helpers/fixtures';
import { makeEvent } from '../helpers/events';
import { renderApp } from '../helpers/render';
import { server } from '../msw/server';

const listOf = (...events: ReturnType<typeof makeEvent>[]) =>
  http.get(`${API}/api/events`, () => HttpResponse.json({ data: events }));

describe('Events page', () => {
  beforeEach(() => saveSession({ token: 'token-user', user: USER }));

  it('shows a loading message, then every upcoming event in the order the API sends', async () => {
    server.use(
      http.get(`${API}/api/events`, async () => {
        await delay(30);
        return HttpResponse.json({
          data: [
            makeEvent({ name: 'Alpha' }),
            makeEvent({ name: 'Beta' }),
            makeEvent({ name: 'Gamma' }),
          ],
        });
      }),
    );
    renderApp('/events');

    expect(screen.getByRole('status')).toHaveTextContent('Loading events…');

    const list = await screen.findByRole('list', { name: 'Events' });
    const names = within(list)
      .getAllByRole('article')
      .map((card) => within(card).getByRole('heading').textContent);
    expect(names).toEqual(['Alpha', 'Beta', 'Gamma']);
    expect(screen.getByText('3 upcoming events')).toBeInTheDocument();
    expect(screen.queryByText('Loading events…')).not.toBeInTheDocument();
  });

  it('says "1 upcoming event" for one', async () => {
    server.use(listOf(makeEvent()));
    renderApp('/events');

    expect(await screen.findByText('1 upcoming event')).toBeInTheDocument();
  });

  it('shows an empty state when there are no upcoming events', async () => {
    server.use(listOf());
    renderApp('/events');

    expect(await screen.findByText('No upcoming events yet.')).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Events' })).not.toBeInTheDocument();
  });

  it('shows the error and a Retry button that loads again', async () => {
    let calls = 0;
    server.use(
      http.get(`${API}/api/events`, () => {
        calls++;
        return calls === 1
          ? HttpResponse.json(errorBody('INTERNAL_ERROR', 'Something went wrong.'), { status: 500 })
          : HttpResponse.json({ data: [makeEvent({ name: 'Back again' })] });
      }),
    );
    const { user } = renderApp('/events');

    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByRole('heading', { name: 'Back again' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
