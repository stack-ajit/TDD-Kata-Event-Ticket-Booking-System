import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createApiClient, resolveApiUrl, type ApiClient } from '../api/client';
import { createSessionStore } from './session';
import type { LoginInput, RegisterInput, Session, User } from './types';

export const SESSION_EXPIRED_MESSAGE = 'Your session has expired. Please log in again.';

export interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  /** A message for the login page, such as the session-expired notice. */
  notice: string | null;
  /** API client that sends the current token. */
  api: ApiClient;
  login(input: LoginInput): Promise<User>;
  register(input: RegisterInput): Promise<User>;
  logout(): void;
  clearNotice(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Holds the logged-in user and their token (kept in localStorage so a reload
 * keeps you logged in), and the API client that uses that token. A 401 on an
 * authenticated call ends the session with SESSION_EXPIRED_MESSAGE; the route
 * guards then send the user to the login page.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [store] = useState(createSessionStore);
  const session = useSyncExternalStore(store.subscribe, store.get);
  const [notice, setNotice] = useState<string | null>(null);

  const end = useCallback(
    (message: string | null) => {
      store.set(null);
      setNotice(message);
      // Nothing cached for one user may be shown to the next.
      queryClient.clear();
    },
    [store, queryClient],
  );

  const start = useCallback(
    (next: Session) => {
      queryClient.clear();
      store.set(next);
      setNotice(null);
      return next.user;
    },
    [store, queryClient],
  );

  const api = useMemo(
    () =>
      createApiClient({
        baseUrl: resolveApiUrl(import.meta.env.VITE_API_URL),
        getToken: () => store.get()?.token ?? null,
        onUnauthorized: (token) => {
          // Only the token that was refused may end the session: several
          // 401s count once, and a late reply for an old session is ignored.
          if (store.get()?.token === token) end(SESSION_EXPIRED_MESSAGE);
        },
      }),
    [store, end],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      isAdmin: session?.user.role === 'admin',
      notice,
      api,
      login: async (input) => start(await api.post<Session>('/api/auth/login', input)),
      register: async (input) => start(await api.post<Session>('/api/auth/register', input)),
      logout: () => end(null),
      clearNotice: () => setNotice(null),
    }),
    [session, notice, api, start, end],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
