import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router';
import { eventKeys, type EventItem } from '../api/events';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { AdminEventList } from '../features/admin/AdminEventList';
import type { AdminNotice } from './AdminEventFormPage';

export function AdminEventsPage() {
  const { api } = useAuth();
  const notice = (useLocation().state as AdminNotice | null)?.notice;
  const events = useQuery({
    queryKey: eventKeys.list(''),
    queryFn: () => api.get<{ data: EventItem[] }>('/api/events').then((body) => body.data),
  });

  return (
    <section aria-labelledby="admin-title">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 id="admin-title" className="text-2xl font-bold text-slate-900">
          Manage events
        </h1>
        <Link
          to="/admin/events/new"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          New event
        </Link>
      </div>

      {notice && (
        <div className="mt-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}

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
            No upcoming events.
          </p>
        )}

        {events.isSuccess && events.data.length > 0 && (
          <AdminEventList
            events={events.data}
            onAddSeats={() => undefined}
            onDelete={() => undefined}
          />
        )}
      </div>
    </section>
  );
}
