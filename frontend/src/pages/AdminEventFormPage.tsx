import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { eventKeys, type EventItem } from '../api/events';
import { useAuth } from '../auth/AuthProvider';
import { EventForm } from '../features/admin/EventForm';
import { EMPTY_EVENT_FORM } from '../features/admin/eventForm';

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
