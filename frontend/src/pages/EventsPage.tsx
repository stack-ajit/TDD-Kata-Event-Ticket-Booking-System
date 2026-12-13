import { useQuery } from '@tanstack/react-query';
import { eventKeys, type EventItem } from '../api/events';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { EventCard } from '../features/events/EventCard';

function countText(count: number): string {
  return count === 1 ? '1 upcoming event' : `${count} upcoming events`;
}

export function EventsPage() {
  const { api } = useAuth();
  const events = useQuery({
    queryKey: eventKeys.list(''),
    queryFn: () => api.get<{ data: EventItem[] }>('/api/events').then((body) => body.data),
  });

  return (
    <section aria-labelledby="events-title">
      <h1 id="events-title" className="text-2xl font-bold text-slate-900">
        Upcoming events
      </h1>

      <div className="mt-6">
        {events.isPending && (
          <p role="status" className="text-slate-600">
            Loading events…
          </p>
        )}

        {events.isError && (
          <div className="space-y-3">
            <Alert tone="error">{events.error.message}</Alert>
            <Button variant="secondary" onClick={() => void events.refetch()}>
              Retry
            </Button>
          </div>
        )}

        {events.isSuccess && events.data.length === 0 && (
          <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-600">
            No upcoming events yet.
          </p>
        )}

        {events.isSuccess && events.data.length > 0 && (
          <>
            <p className="mb-4 text-sm text-slate-600">{countText(events.data.length)}</p>
            <ul aria-label="Events" className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {events.data.map((event) => (
                <li key={event.id} className="flex">
                  <EventCard event={event} onBook={() => undefined} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
