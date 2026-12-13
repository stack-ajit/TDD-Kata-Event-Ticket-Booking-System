import { useId } from 'react';
import type { EventCategory, EventItem } from '../../api/events';
import { formatDateTime, formatRupees } from '../../lib/format';

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  concert: 'Concert',
  conference: 'Conference',
  sports: 'Sports',
  theatre: 'Theatre',
  other: 'Other',
};

const CATEGORY_STYLES: Record<EventCategory, string> = {
  concert: 'bg-fuchsia-100 text-fuchsia-800',
  conference: 'bg-sky-100 text-sky-800',
  sports: 'bg-emerald-100 text-emerald-800',
  theatre: 'bg-amber-100 text-amber-900',
  other: 'bg-slate-100 text-slate-700',
};

/** At or below this many seats, the card warns that few are left. */
const LOW_SEATS = 10;

/** Why the event can't be booked, or null if it can. Started wins over sold out. */
function unavailable(event: EventItem): { badge: string; button: string } | null {
  if (event.hasStarted) return { badge: 'Started', button: 'Event started' };
  if (event.isSoldOut || event.seatsAvailable === 0)
    return { badge: 'Sold out', button: 'Sold out' };
  return null;
}

function seatsText(seats: number): string {
  if (seats === 0) return 'No seats left';
  return seats === 1 ? '1 seat left' : `${seats.toLocaleString('en-IN')} seats left`;
}

export function EventCard({
  event,
  onBook,
}: {
  event: EventItem;
  onBook: (event: EventItem) => void;
}) {
  const titleId = useId();
  const blocked = unavailable(event);
  const lowSeats = !blocked && event.seatsAvailable <= LOW_SEATS;

  return (
    <article
      aria-labelledby={titleId}
      className="flex w-full flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 transition hover:shadow-md"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${CATEGORY_STYLES[event.category]}`}
        >
          {CATEGORY_LABELS[event.category]}
        </span>
        {blocked && (
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs font-semibold text-white">
            {blocked.badge}
          </span>
        )}
        {lowSeats && (
          <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
            Only {event.seatsAvailable} left
          </span>
        )}
      </div>

      <h2 id={titleId} className="mt-3 text-lg font-semibold text-slate-900">
        {event.name}
      </h2>
      <dl className="mt-2 space-y-1 text-sm text-slate-600">
        <div>
          <dt className="sr-only">When</dt>
          <dd>
            <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
          </dd>
        </div>
        <div>
          <dt className="sr-only">Where</dt>
          <dd>{event.venue}</dd>
        </div>
        <div>
          <dt className="sr-only">Seats</dt>
          <dd>{seatsText(event.seatsAvailable)}</dd>
        </div>
      </dl>

      <div className="mt-auto flex items-center justify-between gap-3 pt-5">
        <p className="text-lg font-bold text-slate-900">
          <span className="sr-only">Price per ticket: </span>
          {event.priceCents === 0 ? 'Free' : formatRupees(event.priceCents)}
        </p>
        {blocked ? (
          <button
            type="button"
            disabled
            className="cursor-not-allowed rounded-lg bg-slate-200 px-4 py-2 text-sm font-semibold text-slate-600"
          >
            {blocked.button}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onBook(event)}
            aria-label={`Book tickets for ${event.name}`}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            Book
          </button>
        )}
      </div>
    </article>
  );
}
