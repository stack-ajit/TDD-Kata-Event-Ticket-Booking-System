import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse, delay } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import type { EventItem } from '../../../src/api/events';
import { ADMIN, API, errorBody, saveSession } from '../../helpers/fixtures';
import { makeEvent } from '../../helpers/events';
import { renderApp } from '../../helpers/render';
import { server } from '../../msw/server';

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

const rock = () => makeEvent({ code: 'ROCK-2099', name: 'Rock Night' });

async function openDialog() {
  const view = renderApp('/admin');
  const button = await screen.findByRole('button', { name: 'Delete Rock Night' });
  await view.user.click(button);
  return { ...view, button, dialog: screen.getByRole('dialog', { name: 'Delete this event?' }) };
}

describe('Delete event dialog', () => {
  beforeEach(() => saveSession({ token: 'token-admin', user: ADMIN }));

  it('asks first, naming the event and its code, with Keep event focused', async () => {
    serveEvents([rock()]);
    let deleted = false;
    server.use(
      http.delete(`${API}/api/events/:id`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user, button, dialog } = await openDialog();

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveTextContent('Delete Rock Night (ROCK-2099)?');
    expect(dialog).toHaveTextContent('This cannot be undone.');
    expect(within(dialog).getByRole('button', { name: 'Keep event' })).toHaveFocus();

    await user.click(within(dialog).getByRole('button', { name: 'Keep event' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(deleted).toBe(false);
  });

  it('closes on Escape without deleting', async () => {
    serveEvents([rock()]);
    const { user, button } = await openDialog();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('deletes on confirm, confirms and removes the event from the list', async () => {
    const event = rock();
    const state = serveEvents([event, makeEvent({ name: 'Jazz Evening' })]);
    server.use(
      http.delete(`${API}/api/events/${event.id}`, async () => {
        await delay(20);
        state.events = state.events.filter((e) => e.id !== event.id);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete event' }));
    expect(within(dialog).getByRole('button', { name: 'Deleting…' })).toBeDisabled();

    expect(await screen.findByRole('status')).toHaveTextContent('Deleted Rock Night (ROCK-2099).');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Delete Rock Night' })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: 'Delete Jazz Evening' })).toBeInTheDocument();
  });

  it('shows the server message when the event has bookings, and keeps it in the list', async () => {
    const event = rock();
    serveEvents([event]);
    server.use(
      http.delete(`${API}/api/events/${event.id}`, () =>
        HttpResponse.json(
          errorBody('EVENT_HAS_BOOKINGS', 'This event has bookings and cannot be deleted.'),
          { status: 409 },
        ),
      ),
    );
    const { user, dialog } = await openDialog();

    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete event' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'This event has bookings and cannot be deleted.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Keep event' }));
    expect(screen.getByRole('button', { name: 'Delete Rock Night' })).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('reloads the list when the event was already gone', async () => {
    const event = rock();
    const state = serveEvents([event]);
    server.use(
      http.delete(`${API}/api/events/${event.id}`, () => {
        state.events = [];
        return HttpResponse.json(errorBody('NOT_FOUND', 'Event not found.'), { status: 404 });
      }),
    );
    const { user, dialog } = await openDialog();
    const loadsBefore = state.loads;

    await user.click(within(dialog).getByRole('button', { name: 'Yes, delete event' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Event not found.');
    expect(state.loads).toBeGreaterThan(loadsBefore);
  });
});
