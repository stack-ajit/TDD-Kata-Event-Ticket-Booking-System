import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { Booking } from '../api/bookings';
import { ApiError } from '../api/client';
import { eventKeys, type EventItem } from '../api/events';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { BookingDialog } from '../features/events/BookingDialog';
import { EventCard } from '../features/events/EventCard';
import { SearchFilters } from '../features/events/SearchFilters';
import { API_FIELD_LABELS, checkFilters, hasErrors, readFilters } from '../features/events/filters';
import { formatRupees } from '../lib/format';

function countText(count: number, filtered: boolean): string {
  if (filtered) return count === 1 ? '1 event matches' : `${count} events match`;
  return count === 1 ? '1 upcoming event' : `${count} upcoming events`;
}

/** The server's message, plus any field problems named the way the form names them. */
function ErrorDetails({ error }: { error: Error }) {
  const details = error instanceof ApiError ? error.details : [];
  return (
    <>
      <p>{error.message}</p>
      {details.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {details.map((detail) => (
            <li key={`${detail.field}:${detail.message}`}>
              {API_FIELD_LABELS[detail.field] ?? detail.field}: {detail.message}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function BookedNotice({ booking }: { booking: Booking }) {
  const tickets = booking.tickets === 1 ? '1 ticket' : `${booking.tickets} tickets`;
  return (
    <Alert tone="success">
      Booked {tickets} for {booking.event.name}. Total {formatRupees(booking.totalPriceCents)}.{' '}
      <Link to="/bookings" className="font-semibold underline">
        View my bookings
      </Link>
    </Alert>
  );
}

export function EventsPage() {
  const { api } = useAuth();
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const checked = checkFilters(filters);
  const invalid = hasErrors(checked.errors);
  const filtered = checked.apiQuery !== '';

  const events = useQuery({
    queryKey: eventKeys.list(checked.apiQuery),
    queryFn: () =>
      api
        .get<{ data: EventItem[] }>(
          filtered ? `/api/events/search?${checked.apiQuery}` : '/api/events',
        )
        .then((body) => body.data),
    enabled: !invalid,
  });

  const clear = () => setParams({});

  // The event being booked. Its seat count is read from the latest list, so a
  // refresh after a conflict shows the new number inside the open dialog.
  const [booking, setBooking] = useState<EventItem | null>(null);
  const [booked, setBooked] = useState<Booking | null>(null);
  const bookingEvent = booking
    ? (events.data?.find((event) => event.id === booking.id) ?? booking)
    : null;

  return (
    <section aria-labelledby="events-title">
      <h1 id="events-title" className="text-2xl font-bold text-slate-900">
        Upcoming events
      </h1>

      {booked && (
        <div className="mt-4">
          <BookedNotice booking={booked} />
        </div>
      )}

      <div className="mt-6">
        <SearchFilters
          key={params.toString()}
          initial={filters}
          initialErrors={checked.errors}
          onSearch={(urlQuery) => setParams(new URLSearchParams(urlQuery))}
          onClear={clear}
        />
      </div>

      <div className="mt-6">
        {invalid && <p className="text-slate-600">Fix the highlighted filters to search.</p>}

        {!invalid && events.isPending && (
          <p role="status" className="text-slate-600">
            Loading events…
          </p>
        )}

        {events.isError && (
          <div className="space-y-3">
            <Alert tone="error">
              <ErrorDetails error={events.error} />
            </Alert>
            <Button variant="secondary" onClick={() => void events.refetch()}>
              Retry
            </Button>
          </div>
        )}

        {events.isSuccess && events.data.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-600">
            {filtered ? (
              <>
                <p>No events match these filters.</p>
                <Button variant="secondary" className="mt-4" onClick={clear}>
                  Clear filters
                </Button>
              </>
            ) : (
              <p>No upcoming events yet.</p>
            )}
          </div>
        )}

        {events.isSuccess && events.data.length > 0 && (
          <>
            <p className="mb-4 text-sm text-slate-600">{countText(events.data.length, filtered)}</p>
            <ul aria-label="Events" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events.data.map((event) => (
                <li key={event.id} className="flex">
                  <EventCard
                    event={event}
                    onBook={(chosen) => {
                      setBooked(null);
                      setBooking(chosen);
                    }}
                  />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {bookingEvent && (
        <BookingDialog
          event={bookingEvent}
          onClose={() => setBooking(null)}
          onBooked={(done) => {
            setBooking(null);
            setBooked(done);
          }}
        />
      )}
    </section>
  );
}
