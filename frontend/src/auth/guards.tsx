import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { useAuth } from './AuthProvider';

interface FromState {
  from?: Pick<Location, 'pathname' | 'search' | 'hash'>;
}

/**
 * Where to go after logging in: the page that sent the visitor to login,
 * or the events page. Only paths inside this app are used, never /login
 * or /register themselves, so a redirect cannot loop.
 */
export function afterLoginPath(location: Location): string {
  const from = (location.state as FromState | null)?.from;
  if (!from?.pathname?.startsWith('/') || ['/login', '/register'].includes(from.pathname)) {
    return '/events';
  }
  return `${from.pathname}${from.search ?? ''}${from.hash ?? ''}`;
}

/** Pages for logged-in users. Others go to login, remembering where they were going. */
export function RequireAuth() {
  const { user } = useAuth();
  const location = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: location } satisfies FromState} />;
  return <Outlet />;
}

/**
 * Admin pages. A normal user goes to the events page. This only hides the
 * screens; the API refuses admin actions from non-admins regardless.
 */
export function RequireAdmin() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/events" replace />;
  return <Outlet />;
}

/** Login and sign-up: a logged-in user has no business there. */
export function GuestOnly() {
  const { user } = useAuth();
  const location = useLocation();
  if (user) return <Navigate to={afterLoginPath(location)} replace />;
  return <Outlet />;
}
