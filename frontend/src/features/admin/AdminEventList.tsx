import { useId } from 'react';
import { Link } from 'react-router';
import type { EventItem } from '../../api/events';
import { formatDateTime, formatRupees } from '../../lib/format';
import { useMediaQuery, WIDE_SCREEN } from '../../lib/useMediaQuery';
import { CATEGORY_LABELS } from '../events/EventCard';

export interface AdminEventActions {
  onAddSeats: (event: EventItem) => void;
  onDelete: (event: EventItem) => void;
}

function status(event: EventItem): { label: string; style: string } {
  if (event.hasStarted) return { label: 'Started', style: 'bg-slate-200 text-slate-700' };
  if (event.isSoldOut || event.seatsAvailable === 0)
    return { label: 'Sold out', style: 'bg-slate-800 text-white' };
  return { label: 'On sale', style: 'bg-emerald-100 text-emerald-800' };
}

function StatusBadge({ event }: { event: EventItem }) {
  const { label, style } = status(event);
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${style}`}>{label}</span>
  );
}

const actionLink =
  'rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-400';
const dangerButton =
  'rounded-lg border border-red-200 bg-white px-3 py-1.5 text-sm font-semibold text-red-700 shadow-sm hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500';

function Actions({ event, onAddSeats, onDelete }: { event: EventItem } & AdminEventActions) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link
        to={`/admin/events/${event.id}/edit`}
        aria-label={`Edit ${event.name}`}
        className={actionLink}
      >
        Edit
      </Link>
      <button
        type="button"
        aria-label={`Add seats to ${event.name}`}
        onClick={() => onAddSeats(event)}
        className={actionLink}
      >
        Add seats
      </button>
      <button
        type="button"
        aria-label={`Delete ${event.name}`}
        onClick={() => onDelete(event)}
        className={dangerButton}
      >
        Delete
      </button>
    </div>
  );
}

function EventTable({ events, ...actions }: { events: EventItem[] } & AdminEventActions) {
  const th = 'px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500';
  const td = 'px-4 py-3 align-top text-sm text-slate-700';
  return (
    <div className="overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
      <table aria-label="Upcoming events" className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50">
          <tr>
            {[
              'Code',
              'Event',
              'Category',
              'Starts',
              'Price',
              'Seats left',
              'Status',
              'Actions',
            ].map((label) => (
              <th key={label} scope="col" className={th}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {events.map((event) => (
            <tr key={event.id}>
              <td className={`${td} font-mono text-xs`}>{event.code}</td>
              <td className={td}>
                <span className="block font-semibold text-slate-900">{event.name}</span>
                <span className="block text-slate-500">{event.venue}</span>
              </td>
              <td className={td}>{CATEGORY_LABELS[event.category]}</td>
              <td className={td}>
                <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
              </td>
              <td className={td}>{formatRupees(event.priceCents)}</td>
              <td className={td}>{event.seatsAvailable.toLocaleString('en-IN')}</td>
              <td className={td}>
                <StatusBadge event={event} />
              </td>
              <td className={td}>
                <Actions event={event} {...actions} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function EventCardItem({ event, ...actions }: { event: EventItem } & AdminEventActions) {
  const titleId = useId();
  return (
    <article
      aria-labelledby={titleId}
      className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs text-slate-500">{event.code}</span>
        <StatusBadge event={event} />
      </div>
      <h2 id={titleId} className="text-lg font-semibold text-slate-900">
        {event.name}
      </h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-slate-700">
        <dt className="sr-only">Venue</dt>
        <dd className="col-span-2">{event.venue}</dd>
        <dt className="sr-only">Category</dt>
        <dd>{CATEGORY_LABELS[event.category]}</dd>
        <dt className="sr-only">Starts</dt>
        <dd>
          <time dateTime={event.startsAt}>{formatDateTime(event.startsAt)}</time>
        </dd>
        <dt className="sr-only">Price</dt>
        <dd className="font-semibold">{formatRupees(event.priceCents)}</dd>
        <dt className="sr-only">Seats</dt>
        <dd>
          {event.seatsAvailable === 1
            ? '1 seat left'
            : `${event.seatsAvailable.toLocaleString('en-IN')} seats left`}
        </dd>
      </dl>
      <Actions event={event} {...actions} />
    </article>
  );
}

/** A table on wide screens and a list of cards on phones, with the same actions. */
export function AdminEventList({
  events,
  ...actions
}: { events: EventItem[] } & AdminEventActions) {
  const wide = useMediaQuery(WIDE_SCREEN);
  if (wide) return <EventTable events={events} {...actions} />;
  return (
    <ul aria-label="Upcoming events" className="space-y-4">
      {events.map((event) => (
        <li key={event.id}>
          <EventCardItem event={event} {...actions} />
        </li>
      ))}
    </ul>
  );
}
