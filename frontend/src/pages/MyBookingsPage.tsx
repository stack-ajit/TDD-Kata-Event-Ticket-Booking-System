import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { bookingKeys, type MyBooking } from '../api/bookings';
import { useAuth } from '../auth/AuthProvider';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { BookingCard, ticketsText } from '../features/bookings/BookingCard';
import { CancelDialog } from '../features/bookings/CancelDialog';

export function MyBookingsPage() {
  const { api } = useAuth();
  const bookings = useQuery({
    queryKey: bookingKeys.mine,
    queryFn: () => api.get<{ data: MyBooking[] }>('/api/bookings/me').then((body) => body.data),
  });
  const [cancelling, setCancelling] = useState<MyBooking | null>(null);
  const [cancelled, setCancelled] = useState<MyBooking | null>(null);

  return (
    <section aria-labelledby="bookings-title">
      <h1 id="bookings-title" className="text-2xl font-bold text-slate-900">
        My bookings
      </h1>

      {cancelled && (
        <div className="mt-4">
          <Alert tone="success">
            Cancelled {ticketsText(cancelled.tickets)} for {cancelled.event.name}.
          </Alert>
        </div>
      )}

      <div className="mt-6">
        {bookings.isPending && (
          <p role="status" className="text-slate-600">
            Loading your bookings…
          </p>
        )}

        {bookings.isError && (
          <div className="space-y-3">
            <Alert tone="error">{bookings.error.message}</Alert>
            <Button variant="secondary" onClick={() => void bookings.refetch()}>
              Retry
            </Button>
          </div>
        )}

        {bookings.isSuccess && bookings.data.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-600">
            <p>You have no bookings yet.</p>
            <Link
              to="/events"
              className="mt-4 inline-block font-semibold text-indigo-600 hover:underline"
            >
              Browse events
            </Link>
          </div>
        )}

        {bookings.isSuccess && bookings.data.length > 0 && (
          <ul aria-label="Your bookings" className="space-y-4">
            {bookings.data.map((booking) => (
              <li key={booking.id}>
                <BookingCard
                  booking={booking}
                  onCancel={(chosen) => {
                    setCancelled(null);
                    setCancelling(chosen);
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </div>

      {cancelling && (
        <CancelDialog
          booking={cancelling}
          onClose={() => setCancelling(null)}
          onCancelled={(done) => {
            setCancelling(null);
            setCancelled(done);
          }}
        />
      )}
    </section>
  );
}
