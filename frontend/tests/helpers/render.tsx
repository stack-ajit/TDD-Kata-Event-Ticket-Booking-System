import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { AppRoutes } from '../../src/app/AppRoutes';
import { AuthProvider, useAuth, type AuthContextValue } from '../../src/auth/AuthProvider';

/** Hands the live auth context to a test, e.g. to make an API call that gets 401. */
function AuthSpy({ onAuth }: { onAuth: (auth: AuthContextValue) => void }) {
  onAuth(useAuth());
  return null;
}

/** Reports the router's current path and query string, e.g. "/events?q=rock". */
function LocationSpy({ onLocation }: { onLocation: (url: string) => void }) {
  const { pathname, search } = useLocation();
  onLocation(pathname + search);
  return null;
}

/**
 * Renders the whole app (providers and routes) at `path`, the way a user
 * would see it after opening that URL. Save a session first to start logged in.
 */
export function renderApp(path = '/') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const auth: { current: AuthContextValue | null } = { current: null };
  const location = { current: path };
  // No pause between keystrokes: long typing stays fast on slower PCs.
  const user = userEvent.setup({ delay: null });
  const view = render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthSpy onAuth={(value) => (auth.current = value)} />
        <MemoryRouter initialEntries={[path]}>
          <LocationSpy onLocation={(url) => (location.current = url)} />
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>,
  );
  return { user, queryClient, auth, location, ...view };
}
