import { useMutation, useQueryClient } from '@tanstack/react-query';
import { bookingKeys, type MyBooking } from '../../api/bookings';
import { eventKeys } from '../../api/events';
import { useAuth } from '../../auth/AuthProvider';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { ticketsText } from './BookingCard';

interface CancelDialogProps {
  booking: MyBooking;
  onClose: () => void;
  onCancelled: (booking: MyBooking) => void;
}

/** Asks before cancelling. "Keep booking" has focus, so Enter does no harm. */
export function CancelDialog({ booking, onClose, onCancelled }: CancelDialogProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: bookingKeys.mine });
    void queryClient.invalidateQueries({ queryKey: eventKeys.all });
  };

  const cancel = useMutation({
    mutationFn: () => api.post<MyBooking>(`/api/bookings/${booking.id}/cancel`),
    onSuccess: (done) => {
      refresh();
      onCancelled(done);
    },
    onError: refresh,
  });

  return (
    <Dialog title="Cancel this booking?" onClose={onClose}>
      <p className="text-slate-700">
        Cancel {ticketsText(booking.tickets)} for {booking.event.name}?
      </p>
      <p className="mt-2 font-semibold text-red-700">This cannot be undone.</p>
      {cancel.isError && (
        <div className="mt-4">
          <Alert tone="error">{cancel.error.message}</Alert>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Keep booking
        </Button>
        <Button
          className="bg-red-600 hover:bg-red-700 focus-visible:outline-red-600 disabled:bg-red-300"
          disabled={cancel.isPending}
          onClick={() => cancel.mutate()}
        >
          {cancel.isPending ? 'Cancelling…' : 'Yes, cancel booking'}
        </Button>
      </div>
    </Dialog>
  );
}
