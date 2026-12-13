import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EventCard } from '../../src/features/events/EventCard';
import { makeEvent } from '../helpers/events';

function setup(overrides: Parameters<typeof makeEvent>[0] = {}) {
  const event = makeEvent({ name: 'Rock Night', ...overrides });
  const onBook = vi.fn();
  render(<EventCard event={event} onBook={onBook} />);
  return { event, onBook, card: screen.getByRole('article', { name: 'Rock Night' }) };
}

describe('EventCard', () => {
  it('shows the name, category, venue, local date and time, price and seats left', () => {
    const { card } = setup({ venue: 'NSCI Dome', category: 'sports', seatsAvailable: 120 });

    expect(within(card).getByRole('heading', { name: 'Rock Night' })).toBeInTheDocument();
    expect(within(card).getByText('Sports')).toBeInTheDocument();
    expect(within(card).getByText('NSCI Dome')).toBeInTheDocument();
    expect(within(card).getByText('Mon, 15 Jun 2099, 6:30 pm')).toBeInTheDocument();
    expect(within(card).getByText('₹1,500.00')).toBeInTheDocument();
    expect(within(card).getByText('120 seats left')).toBeInTheDocument();
  });

  it('puts the start time in a machine-readable <time> element', () => {
    const { card } = setup();

    expect(within(card).getByText('Mon, 15 Jun 2099, 6:30 pm').closest('time')).toHaveAttribute(
      'datetime',
      '2099-06-15T13:00:00.000Z',
    );
  });

  it('shows "Free" for a free event', () => {
    const { card } = setup({ priceCents: 0 });

    expect(within(card).getByText('Free')).toBeInTheDocument();
  });

  it.each([
    [10, 'Only 10 left'],
    [2, 'Only 2 left'],
    [1, 'Only 1 left'],
  ])('warns when seats are low: %i -> "%s"', (seats, badge) => {
    const { card } = setup({ seatsAvailable: seats });

    expect(within(card).getByText(badge)).toBeInTheDocument();
  });

  it('shows no low-seat warning above 10', () => {
    const { card } = setup({ seatsAvailable: 11 });

    expect(within(card).queryByText(/^Only/)).not.toBeInTheDocument();
  });

  it('lets the user book: the button names the event and calls onBook', async () => {
    const { card, event, onBook } = setup();

    await userEvent.click(
      within(card).getByRole('button', { name: 'Book tickets for Rock Night' }),
    );

    expect(onBook).toHaveBeenCalledExactlyOnceWith(event);
  });

  it('disables booking for a sold-out event and says why', () => {
    const { card } = setup({ seatsAvailable: 0, isSoldOut: true });

    expect(within(card).getAllByText('Sold out')).toHaveLength(2);
    expect(within(card).getByRole('button', { name: 'Sold out' })).toBeDisabled();
  });

  it('disables booking for an event that has started and says why', () => {
    const { card } = setup({ hasStarted: true, seatsAvailable: 0, isSoldOut: true });

    expect(within(card).getByText('Started')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Event started' })).toBeDisabled();
  });
});
