import { Navigate, Route, Routes } from 'react-router';
import { EventsPage } from '../pages/EventsPage';
import { LoginPage } from '../pages/LoginPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/events" replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/events" element={<EventsPage />} />
    </Routes>
  );
}
