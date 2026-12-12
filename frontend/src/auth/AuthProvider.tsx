// Red stub: the shape of the auth context only, so tests fail on behaviour.
import { createContext, useContext, type ReactNode } from 'react';
import type { ApiClient } from '../api/client';
import type { LoginInput, RegisterInput, User } from './types';

export const SESSION_EXPIRED_MESSAGE = 'Your session has expired. Please log in again.';

export interface AuthContextValue {
  user: User | null;
  isAdmin: boolean;
  notice: string | null;
  api: ApiClient;
  login(input: LoginInput): Promise<User>;
  register(input: RegisterInput): Promise<User>;
  logout(): void;
  clearNotice(): void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const notImplemented = () => Promise.reject(new Error('Not implemented'));
  const value: AuthContextValue = {
    user: null,
    isAdmin: false,
    notice: null,
    api: { get: notImplemented, post: notImplemented, put: notImplemented, delete: notImplemented },
    login: notImplemented,
    register: notImplemented,
    logout: () => undefined,
    clearNotice: () => undefined,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>.');
  return value;
}
