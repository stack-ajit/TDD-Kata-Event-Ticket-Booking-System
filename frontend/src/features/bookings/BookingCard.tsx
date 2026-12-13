import { useId } from 'react';
import type { BookingStatus, MyBooking } from '../../api/bookings';
import { Button } from '../../components/ui/Button';
import { formatDateTime, formatRupees } from '../../lib/format';

const STATUS: Record<BookingStatus, { label: string; style: string }> = {
  confirmed: { label: 'Confirmed', style: 'bg-emerald-100 text-emerald-800' },
  cancelled: { label: 'Cancelled', style: 'bg-slate-200 text-slate-700' },
};

export function ticketsText(tickets: number): string {
  return tickets === 1 ? '1 ticket' : `${tickets.toLocaleString('en-IN')} tickets`;
}

export function BookingCard({
  booking,
  onCancel,
}: {
  booking: MyBooking;
  onCancel: (booking: MyBooking) => void;
}) {
  const titleId = useId();
  const status = STATUS[booking.status];

  return (
    <article
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={titleId} className="text-lg font-semibold text-slate-900">
            {booking.event.name}
          </h2>
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${status.style}`}>
            {status.label}
          </span>
        </div>
        <p className="text-sm text-slate-600">
          <time dateTime={booking.event.startsAt}>{formatDateTime(booking.event.startsAt)}</time>
        </p>
        <dl className="grid grid-cols-3 gap-4 text-sm">
          <div>
            <dt className="text-slate-500">Tickets</dt>
            <dd className="font-medium text-slate-900">{ticketsText(booking.tickets)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Unit price</dt>
            <dd className="font-medium text-slate-900">{formatRupees(booking.unitPriceCents)}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Total</dt>
            <dd className="font-semibold text-slate-900">
              {formatRupees(booking.totalPriceCents)}
            </dd>
          </div>
        </dl>
        <p className="text-xs text-slate-500">
          {booking.cancelledAt
            ? `Cancelled ${formatDateTime(booking.cancelledAt)}`
            : `Booked ${formatDateTime(booking.bookedAt)}`}
        </p>
      </div>
      {booking.canCancel && (
        <Button
          variant="secondary"
          aria-label={`Cancel booking for ${booking.event.name}`}
          onClick={() => onCancel(booking)}
        >
          Cancel booking
        </Button>
      )}
    </article>
  );
}
