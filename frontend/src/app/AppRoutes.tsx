import { Navigate, Route, Routes } from 'react-router';
import { AppLayout } from './AppLayout';
import { GuestOnly, RequireAdmin, RequireAuth } from '../auth/guards';
import { EditEventPage, NewEventPage } from '../pages/AdminEventFormPage';
import { AdminEventsPage } from '../pages/AdminEventsPage';
import { EventsPage } from '../pages/EventsPage';
import { LoginPage } from '../pages/LoginPage';
import { MyBookingsPage } from '../pages/MyBookingsPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { RegisterPage } from '../pages/RegisterPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/events" replace />} />
          <Route path="/events" element={<EventsPage />} />
          <Route path="/bookings" element={<MyBookingsPage />} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin" element={<AdminEventsPage />} />
            <Route path="/admin/events/new" element={<NewEventPage />} />
            <Route path="/admin/events/:id/edit" element={<EditEventPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Route>
    </Routes>
  );
}
