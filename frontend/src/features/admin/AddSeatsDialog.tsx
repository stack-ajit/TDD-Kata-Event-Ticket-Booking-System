import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { eventKeys, type EventItem } from '../../api/events';
import { useAuth } from '../../auth/AuthProvider';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { EVENT_FORM_LIMITS } from './eventRules';

const inr = (n: number) => n.toLocaleString('en-IN');
const seatsText = (n: number) => (n === 1 ? '1 seat' : `${inr(n)} seats`);

function checkSeats(text: string, room: number): { seats: number } | { error: string } | null {
  if (text.trim() === '') return null;
  if (!/^\d+$/.test(text.trim()) || Number(text) < 1)
    return { error: 'Enter a whole number of seats, 1 or more.' };
  if (Number(text) > room) return { error: `You can add at most ${seatsText(room)}.` };
  return { seats: Number(text) };
}

interface AddSeatsDialogProps {
  /** The event as last loaded, so the room left stays current. */
  event: EventItem;
  onClose: () => void;
  onAdded: (event: EventItem, added: number) => void;
}

export function AddSeatsDialog({ event, onClose, onAdded }: AddSeatsDialogProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [text, setText] = useState('');
  const inputId = useId();
  const room = Math.max(EVENT_FORM_LIMITS.maxSeats - event.seatsAvailable, 0);
  const checked = checkSeats(text, room);
  const error = checked && 'error' in checked ? checked.error : null;
  const seats = checked && 'seats' in checked ? checked.seats : null;

  const add = useMutation({
    mutationFn: (count: number) =>
      api.post<EventItem>(`/api/events/${event.id}/add-seats`, { seats: count }),
    onSuccess: (updated, count) => {
      void queryClient.invalidateQueries({ queryKey: eventKeys.all });
      onAdded(updated, count);
    },
    // The count or the event may have changed: load the list again.
    onError: () => void queryClient.invalidateQueries({ queryKey: eventKeys.all }),
  });

  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [error ? errorId : null, room > 0 ? hintId : null].filter(Boolean).join(' ');

  return (
    <Dialog title={`Add seats to ${event.name}`} onClose={onClose}>
      <form
        noValidate
        className="space-y-4"
        onSubmit={(submit) => {
          submit.preventDefault();
          if (seats !== null && !add.isPending) add.mutate(seats);
        }}
      >
        <p className="text-slate-700">{seatsText(event.seatsAvailable)} left now.</p>
        {room === 0 && (
          <Alert tone="info">
            This event already has the maximum of {inr(EVENT_FORM_LIMITS.maxSeats)} seats.
          </Alert>
        )}
        <div>
          <label htmlFor={inputId} className="block text-sm font-medium text-slate-700">
            Seats to add
          </label>
          <input
            id={inputId}
            inputMode="numeric"
            value={text}
            disabled={room === 0}
            onChange={(change) => setText(change.target.value)}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy || undefined}
            className={`mt-1 block w-32 rounded-lg border px-3 py-2 text-slate-900 shadow-sm outline-none focus:ring-2 disabled:bg-slate-100 ${
              error
                ? 'border-red-500 focus:ring-red-200'
                : 'border-slate-300 focus:border-indigo-500 focus:ring-indigo-200'
            }`}
          />
          {error && (
            <p id={errorId} className="mt-1 text-sm text-red-600">
              {error}
            </p>
          )}
          {room > 0 && (
            <p id={hintId} className="mt-1 text-xs text-slate-500">
              1 to {inr(room)}. An event can have at most {inr(EVENT_FORM_LIMITS.maxSeats)} seats
              left.
            </p>
          )}
        </div>
        {add.isError && <Alert tone="error">{add.error.message}</Alert>}
        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={seats === null || add.isPending}>
            {add.isPending ? 'Adding…' : 'Add seats'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
