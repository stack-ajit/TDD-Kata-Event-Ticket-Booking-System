import request from 'supertest';
import type { Express } from 'express';
import { testPool } from './db.js';

/** Sends POST /api/events/:id/book with an optional token and body. */
export function bookEvent(app: Express, eventId: string, token?: string, body?: unknown) {
  const req = request(app).post(`/api/events/${eventId}/book`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return body === undefined ? req : req.send(body as object);
}

/** The event's seats_available, read straight from the database. */
export async function seatsOf(eventId: string): Promise<number> {
  const { rows } = await testPool.query<{ seats_available: number }>(
    'SELECT seats_available FROM events WHERE id = $1',
    [eventId],
  );
  return rows[0]!.seats_available;
}

/** Every booking row, oldest first, as stored. */
export async function bookingRows() {
  const { rows } = await testPool.query<{
    id: string;
    user_id: string;
    event_id: string;
    tickets: number;
    unit_price_cents: number;
    total_price_cents: string;
    status: string;
    booked_at: Date;
    cancelled_at: Date | null;
  }>('SELECT * FROM bookings ORDER BY booked_at, id');
  return rows;
}

/** Sends GET /api/bookings/me with an optional token. */
export function myBookings(app: Express, token?: string) {
  const req = request(app).get('/api/bookings/me');
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req;
}

/** Sends POST /api/bookings/:id/cancel with an optional token. */
export function cancelBooking(app: Express, bookingId: string, token?: string) {
  const req = request(app).post(`/api/bookings/${bookingId}/cancel`);
  if (token) req.set('Authorization', `Bearer ${token}`);
  return req;
}

/** One booking's status and cancelled_at, read straight from the database. */
export async function bookingState(bookingId: string) {
  const { rows } = await testPool.query<{ status: string; cancelled_at: Date | null }>(
    'SELECT status, cancelled_at FROM bookings WHERE id = $1',
    [bookingId],
  );
  return rows[0]!;
}
