import { screen, within } from '@testing-library/react';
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

async function openDialog(name = 'Rock Night') {
  const view = renderApp('/admin');
  const button = await screen.findByRole('button', { name: `Add seats to ${name}` });
  await view.user.click(button);
  return { ...view, button, dialog: screen.getByRole('dialog', { name: `Add seats to ${name}` }) };
}

describe('Add seats dialog', () => {
  beforeEach(() => saveSession({ token: 'token-admin', user: ADMIN }));

  it('opens with the current seats, the room left under the cap, and focus in the box', async () => {
    serveEvents([makeEvent({ name: 'Rock Night', seatsAvailable: 118 })]);
    const { dialog } = await openDialog();
    const box = within(dialog).getByLabelText('Seats to add');

    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveTextContent('118 seats left now.');
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription(
      '1 to 99,882. An event can have at most 1,00,000 seats left.',
    );
    expect(within(dialog).getByRole('button', { name: 'Add seats' })).toBeDisabled();
  });

  it('refuses a count that is not a whole number, or more than the cap allows', async () => {
    serveEvents([makeEvent({ name: 'Rock Night', seatsAvailable: 99_990 })]);
    const { user, dialog } = await openDialog();
    const box = within(dialog).getByLabelText('Seats to add');
    const add = within(dialog).getByRole('button', { name: 'Add seats' });

    await user.type(box, '0');
    expect(box).toHaveAccessibleDescription(
      'Enter a whole number of seats, 1 or more. 1 to 10. An event can have at most 1,00,000 seats left.',
    );
    expect(add).toBeDisabled();

    await user.clear(box);
    await user.type(box, '11');
    expect(box).toHaveAccessibleDescription(
      'You can add at most 10 seats. 1 to 10. An event can have at most 1,00,000 seats left.',
    );
    expect(add).toBeDisabled();

    await user.clear(box);
    await user.type(box, '10');
    expect(box).not.toHaveAttribute('aria-invalid');
    expect(add).toBeEnabled();
  });

  it('says when the event is already at the cap', async () => {
    serveEvents([makeEvent({ name: 'Rock Night', seatsAvailable: 100_000 })]);
    const { dialog } = await openDialog();

    expect(dialog).toHaveTextContent('This event already has the maximum of 1,00,000 seats.');
    expect(within(dialog).getByLabelText('Seats to add')).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Add seats' })).toBeDisabled();
  });

  it('adds the seats, closes, confirms and shows the new count', async () => {
    const rock = makeEvent({ name: 'Rock Night', seatsAvailable: 118 });
    const state = serveEvents([rock]);
    let sent: unknown;
    server.use(
      http.post(`${API}/api/events/${rock.id}/add-seats`, async ({ request }) => {
        sent = await request.json();
        await delay(20);
        const updated = { ...rock, seatsAvailable: 168 };
        state.events = [updated];
        return HttpResponse.json(updated);
      }),
    );
    const { user, dialog, button } = await openDialog();

    await user.type(within(dialog).getByLabelText('Seats to add'), '50');
    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }));
    expect(within(dialog).getByRole('button', { name: 'Adding…' })).toBeDisabled();

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Added 50 seats to Rock Night. 168 seats left now.',
    );
    expect(sent).toEqual({ seats: 50 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    const row = screen.getAllByRole('row')[1] as HTMLElement;
    expect(await within(row).findByText('168')).toBeInTheDocument();
  });

  it.each([
    ['SEAT_LIMIT_EXCEEDED', 'Only 5 more seats can be added; the limit is 100,000.'],
    ['EVENT_STARTED', 'This event has already started.'],
  ])('on %s keeps the dialog open with the message and reloads the list', async (code, message) => {
    const rock = makeEvent({ name: 'Rock Night', seatsAvailable: 118 });
    const state = serveEvents([rock]);
    server.use(
      http.post(`${API}/api/events/${rock.id}/add-seats`, () =>
        HttpResponse.json(errorBody(code, message), { status: 409 }),
      ),
    );
    const { user, dialog } = await openDialog();
    const loadsBefore = state.loads;

    await user.type(within(dialog).getByLabelText('Seats to add'), '50');
    await user.click(within(dialog).getByRole('button', { name: 'Add seats' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(state.loads).toBeGreaterThan(loadsBefore);
  });

  it('closes on Escape and on Cancel, giving focus back to its button', async () => {
    serveEvents([makeEvent({ name: 'Rock Night' })]);
    const { user, button } = await openDialog();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();

    await user.click(button);
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('keeps Tab inside the dialog', async () => {
    serveEvents([makeEvent({ name: 'Rock Night' })]);
    const { user, dialog } = await openDialog();
    const box = within(dialog).getByLabelText('Seats to add');
    await user.type(box, '5');
    const add = within(dialog).getByRole('button', { name: 'Add seats' });

    add.focus();
    await user.tab();
    expect(box).toHaveFocus();
    await user.tab({ shift: true });
    expect(add).toHaveFocus();
  });
});
