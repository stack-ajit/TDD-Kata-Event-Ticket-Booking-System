import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { eventKeys, type EventItem } from '../api/events';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { AddSeatsDialog } from '../features/admin/AddSeatsDialog';
import { AdminEventList } from '../features/admin/AdminEventList';
import { DeleteEventDialog } from '../features/admin/DeleteEventDialog';
import type { AdminNotice } from './AdminEventFormPage';

export function AdminEventsPage() {
  const { api } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  // A confirmation from the create or edit page arrives in the history
  // entry's state. Keep it on screen, then clear it from history so a
  // reload or Back does not show it again.
  const [notice, setNotice] = useState<string | null>(
    () => (location.state as AdminNotice | null)?.notice ?? null,
  );
  useEffect(() => {
    if (location.state) void navigate(location.pathname, { replace: true, state: null });
  }, [location.state, location.pathname, navigate]);
  const events = useQuery({
    queryKey: eventKeys.list(''),
    queryFn: () => api.get<{ data: EventItem[] }>('/api/events').then((body) => body.data),
  });

  // The event whose seats are being added; read from the latest list so the
  // room left is current after a reload.
  const [addingTo, setAddingTo] = useState<EventItem | null>(null);
  const addingEvent = addingTo
    ? (events.data?.find((event) => event.id === addingTo.id) ?? addingTo)
    : null;

  const [deleting, setDeleting] = useState<EventItem | null>(null);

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
            onAddSeats={(event) => {
              setNotice(null);
              setAddingTo(event);
            }}
            onDelete={(event) => {
              setNotice(null);
              setDeleting(event);
            }}
          />
        )}
      </div>

      {addingEvent && (
        <AddSeatsDialog
          event={addingEvent}
          onClose={() => setAddingTo(null)}
          onAdded={(updated, added) => {
            setAddingTo(null);
            const left = updated.seatsAvailable.toLocaleString('en-IN');
            setNotice(
              `Added ${added.toLocaleString('en-IN')} ${added === 1 ? 'seat' : 'seats'} to ${updated.name}. ${left} ${updated.seatsAvailable === 1 ? 'seat' : 'seats'} left now.`,
            );
          }}
        />
      )}

      {deleting && (
        <DeleteEventDialog
          event={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={(gone) => {
            setDeleting(null);
            setNotice(`Deleted ${gone.name} (${gone.code}).`);
          }}
        />
      )}
    </section>
  );
}
