import { useMutation, useQueryClient } from '@tanstack/react-query';
import { eventKeys, type EventItem } from '../../api/events';
import { useAuth } from '../../auth/AuthProvider';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';

interface DeleteEventDialogProps {
  event: EventItem;
  onClose: () => void;
  onDeleted: (event: EventItem) => void;
}

/** Asks before deleting. "Keep event" has focus, so Enter does no harm. */
export function DeleteEventDialog({ event, onClose, onDeleted }: DeleteEventDialogProps) {
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const refresh = () => void queryClient.invalidateQueries({ queryKey: eventKeys.all });

  const remove = useMutation({
    mutationFn: () => api.delete<void>(`/api/events/${event.id}`),
    onSuccess: () => {
      refresh();
      onDeleted(event);
    },
    onError: refresh,
  });

  return (
    <Dialog title="Delete this event?" onClose={onClose}>
      <p className="text-slate-700">
        Delete {event.name} ({event.code})?
      </p>
      <p className="mt-2 font-semibold text-red-700">This cannot be undone.</p>
      <p className="mt-2 text-sm text-slate-500">
        An event that has any bookings cannot be deleted.
      </p>
      {remove.isError && (
        <div className="mt-4">
          <Alert tone="error">{remove.error.message}</Alert>
        </div>
      )}
      <div className="mt-6 flex justify-end gap-3">
        <Button variant="secondary" onClick={onClose}>
          Keep event
        </Button>
        <Button
          className="bg-red-600 hover:bg-red-700 focus-visible:outline-red-600 disabled:bg-red-300"
          disabled={remove.isPending}
          onClick={() => remove.mutate()}
        >
          {remove.isPending ? 'Deleting…' : 'Yes, delete event'}
        </Button>
      </div>
    </Dialog>
  );
}
