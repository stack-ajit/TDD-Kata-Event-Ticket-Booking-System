import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useParams } from 'react-router';
import { eventKeys, type EventItem } from '../api/events';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { EventForm } from '../features/admin/EventForm';
import { EMPTY_EVENT_FORM, eventToForm } from '../features/admin/eventRules';

/** Passed to /admin in router state, so the list can confirm what happened. */
export interface AdminNotice {
  notice: string;
}

export function NewEventPage() {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return (
    <section aria-labelledby="event-form-title" className="mx-auto max-w-3xl">
      <h1 id="event-form-title" className="mb-6 text-2xl font-bold text-slate-900">
        New event
      </h1>
      <EventForm
        mode="create"
        initial={EMPTY_EVENT_FORM}
        submitLabel="Create event"
        onSubmit={async (payload) => {
          const created = await api.post<EventItem>('/api/events', payload);
          await queryClient.invalidateQueries({ queryKey: eventKeys.all });
          const state: AdminNotice = { notice: `Created ${created.name} (${created.code}).` };
          await navigate('/admin', { state });
        }}
      />
    </section>
  );
}

export function EditEventPage() {
  const { id } = useParams();
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const events = useQuery({
    queryKey: eventKeys.list(''),
    queryFn: () => api.get<{ data: EventItem[] }>('/api/events').then((body) => body.data),
  });
  const event = events.data?.find((item) => item.id === id);

  return (
    <section aria-labelledby="event-form-title" className="mx-auto max-w-3xl">
      {events.isPending && (
        <p role="status" className="text-slate-600">
          Loading event…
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

      {events.isSuccess && !event && (
        <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-600">
          <p>This event was not found. It may have been deleted or already started.</p>
          <Link
            to="/admin"
            className="mt-4 inline-block font-semibold text-indigo-600 hover:underline"
          >
            Back to events
          </Link>
        </div>
      )}

      {event && (
        <>
          <h1 id="event-form-title" className="mb-6 text-2xl font-bold text-slate-900">
            Edit {event.name}
          </h1>
          <EventForm
            key={event.id}
            mode="edit"
            initial={eventToForm(event)}
            submitLabel="Save changes"
            onSubmit={async (payload) => {
              const saved = await api.put<EventItem>(`/api/events/${event.id}`, payload);
              await queryClient.invalidateQueries({ queryKey: eventKeys.all });
              const state: AdminNotice = { notice: `Saved ${saved.name} (${saved.code}).` };
              await navigate('/admin', { state });
            }}
          />
        </>
      )}
    </section>
  );
}
