import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { bookingKeys, type Booking } from '../../api/bookings';
import { eventKeys, type EventItem } from '../../api/events';
import { useAuth } from '../../auth/AuthProvider';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { formatDateTime, formatRupees } from '../../lib/format';

/** The same wording the API uses when there are not enough seats. */
export function seatsMessage(seats: number): string {
  if (seats <= 0) return 'This event is sold out.';
  return seats === 1 ? 'Only 1 seat is available.' : `Only ${seats} seats are available.`;
}

function blockedReason(event: EventItem): string | null {
  if (event.hasStarted) return 'This event has already started.';
  if (event.isSoldOut || event.seatsAvailable <= 0) return 'This event is sold out.';
  return null;
}

/** The ticket count, or an error for the box. */
function checkTickets(text: string, seats: number): { tickets: number } | { error: string } {
  if (!/^\d+$/.test(text.trim()) || Number(text) < 1)
    return { error: 'Enter a whole number of tickets, 1 or more.' };
  const tickets = Number(text);
  if (tickets > seats) return { error: seatsMessage(seats) };
  return { tickets };
}

interface BookingDialogProps {
  /** The event as last loaded, so the seat count stays current. */
  event: EventItem;
  onClose: () => void;
  onBooked: (booking: Booking) => void;
}

export function BookingDialog({ event, onClose, onBooked }: BookingDialogProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [text, setText] = useState('1');
  const [serverError, setServerError] = useState<string | null>(null);
  const inputId = useId();

  const seats = event.seatsAvailable;
  const checked = checkTickets(text, seats);
  const tickets = 'tickets' in checked ? checked.tickets : null;
  const blocked = blockedReason(event);

  const book = useMutation({
    mutationFn: (count: number) =>
      api.post<Booking>(`/api/events/${event.id}/book`, { tickets: count }),
    onSuccess: (booking) => {
      void queryClient.invalidateQueries({ queryKey: eventKeys.all });
      void queryClient.invalidateQueries({ queryKey: bookingKeys.mine });
      onBooked(booking);
    },
    onError: (error) => {
      setServerError(error.message);
      // The seat count (or the event itself) may have changed: load it again.
      void queryClient.invalidateQueries({ queryKey: eventKeys.all });
    },
  });

  const step = (by: number) => {
    const current = tickets ?? 1;
    setText(String(Math.min(Math.max(current + by, 1), Math.max(seats, 1))));
  };

  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const error = 'error' in checked ? checked.error : null;

  return (
    <Dialog title={`Book tickets for ${event.name}`} onClose={onClose}>
      <form
        noValidate
        onSubmit={(submit) => {
          submit.preventDefault();
          if (tickets !== null && !blocked && !book.isPending) {
            setServerError(null);
            book.mutate(tickets);
          }
        }}
        className="space-y-4"
      >
        <dl className="space-y-1 text-sm text-slate-600">
          <div className="flex gap-2">
            <dt className="sr-only">When</dt>
            <dd>{formatDateTime(event.startsAt)}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="sr-only">Venue</dt>
            <dd>{event.venue}</dd>
          </div>
          <div className="flex gap-2">
            <dt>Price per ticket:</dt>
            <dd className="font-medium text-slate-900">{formatRupees(event.priceCents)}</dd>
          </div>
        </dl>

        <div>
          <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
            Tickets
          </label>
          <div className="mt-1 flex items-center gap-2">
            <Button
              variant="secondary"
              aria-label="Remove a ticket"
              disabled={(tickets ?? 1) <= 1}
              onClick={() => step(-1)}
            >
              −
            </Button>
            <input
              id={inputId}
              inputMode="numeric"
              value={text}
              onChange={(change) => setText(change.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={[error ? errorId : null, hintId].filter(Boolean).join(' ')}
              className={`block w-20 rounded-lg border px-3 py-2 text-center text-slate-900 shadow-sm outline-none focus:ring-2 ${
                error
                  ? 'border-red-500 focus:ring-red-200'
                  : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
              }`}
            />
            <Button
              variant="secondary"
              aria-label="Add a ticket"
              disabled={(tickets ?? 0) >= seats}
              onClick={() => step(1)}
            >
              +
            </Button>
          </div>
          {error && (
            <p id={errorId} className="mt-1 text-sm text-red-600">
              {error}
            </p>
          )}
          <p id={hintId} className="mt-1 text-xs text-slate-500">
            {seats > 0 ? `Up to ${seats.toLocaleString('en-IN')} available.` : 'No seats left.'}
          </p>
        </div>

        <p aria-live="polite" className="text-base font-semibold text-slate-900">
          Total: {tickets === null ? '—' : formatRupees(event.priceCents * tickets)}
        </p>

        {serverError && <Alert tone="error">{serverError}</Alert>}
        {!serverError && blocked && <Alert tone="info">{blocked}</Alert>}

        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={tickets === null || blocked !== null || book.isPending}>
            {book.isPending ? 'Booking…' : 'Confirm booking'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
