import type { Role, Session } from './types';

export const SESSION_KEY = 'ticketing.session';

const ROLES: readonly Role[] = ['user', 'admin'];

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

/** True only for { token, user: { id, name, email, role } } with a known role. */
function isSession(value: unknown): value is Session {
  if (typeof value !== 'object' || value === null) return false;
  const { token, user } = value as { token?: unknown; user?: unknown };
  if (!isText(token) || typeof user !== 'object' || user === null) return false;
  const { id, name, email, role } = user as Record<string, unknown>;
  return isText(id) && isText(name) && isText(email) && ROLES.includes(role as Role);
}

/**
 * The session saved by an earlier visit, or null. Anything malformed (edited
 * by hand, or saved by an older version) is removed rather than trusted. The
 * role here only decides what the UI shows; the server checks it on every call.
 */
export function readSession(storage: Storage = localStorage): Session | null {
  const raw = storage.getItem(SESSION_KEY);
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (isSession(parsed)) return parsed;
  } catch {
    // Not JSON: fall through and remove it.
  }
  storage.removeItem(SESSION_KEY);
  return null;
}

export function writeSession(session: Session, storage: Storage = localStorage): void {
  storage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearSession(storage: Storage = localStorage): void {
  storage.removeItem(SESSION_KEY);
}

export interface SessionStore {
  get(): Session | null;
  /** Saves (or with null, removes) the session and tells subscribers. */
  set(session: Session | null): void;
  subscribe(listener: () => void): () => void;
}

/**
 * The current session, outside React, so the API client always reads the
 * latest token, even between a login and the next render. React reads it
 * with useSyncExternalStore.
 */
export function createSessionStore(storage: Storage = localStorage): SessionStore {
  let session = readSession(storage);
  const listeners = new Set<() => void>();
  return {
    get: () => session,
    set(next) {
      session = next;
      if (next) writeSession(next, storage);
      else clearSession(storage);
      listeners.forEach((listener) => listener());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
