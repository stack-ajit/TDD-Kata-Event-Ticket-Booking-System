/** One invalid field, as the API reports it in error.details. */
export interface FieldError {
  field: string;
  message: string;
}

/** Any failed API call. `code` is the API's error code, or NETWORK_ERROR / UNKNOWN_ERROR. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: FieldError[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const DEFAULT_API_URL = 'http://localhost:4000';

/** VITE_API_URL without a trailing slash, or the local backend when it is not set. */
export function resolveApiUrl(value: string | undefined): string {
  const url = value?.trim();
  return url ? url.replace(/\/+$/, '') : DEFAULT_API_URL;
}

export interface ApiClientOptions {
  baseUrl: string;
  /** The current session's token, or null when logged out. */
  getToken: () => string | null;
  /**
   * Called when a request that sent a token gets 401: the session has
   * expired or was revoked. Receives the token that was refused, so a late
   * reply to an old session cannot end a newer one.
   */
  onUnauthorized?: (token: string) => void;
}

export interface ApiClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

const GENERIC_MESSAGE = 'Something went wrong. Please try again.';
const NETWORK_MESSAGE = 'Cannot reach the server. Check your connection and try again.';

interface ErrorBody {
  error: { code: string; message: string; details?: FieldError[] };
}

function isErrorBody(value: unknown): value is ErrorBody {
  if (typeof value !== 'object' || value === null || !('error' in value)) return false;
  const error = (value as { error: unknown }).error;
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  );
}

async function toApiError(response: Response): Promise<ApiError> {
  const body: unknown = await response.json().catch(() => undefined);
  if (!isErrorBody(body)) return new ApiError(response.status, 'UNKNOWN_ERROR', GENERIC_MESSAGE);
  const { code, message, details } = body.error;
  return new ApiError(response.status, code, message, Array.isArray(details) ? details : []);
}

/** A small fetch wrapper: JSON in and out, the bearer token, and typed errors. */
export function createApiClient({
  baseUrl,
  getToken,
  onUnauthorized,
}: ApiClientOptions): ApiClient {
  async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const token = getToken();
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;

    let response: Response;
    try {
      response = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', NETWORK_MESSAGE);
    }

    if (!response.ok) {
      const error = await toApiError(response);
      // Only a request that carried a token can mean "your session ended".
      // Login and register send none, so a wrong password never lands here.
      if (response.status === 401 && token) onUnauthorized?.(token);
      throw error;
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body),
    delete: (path) => request('DELETE', path),
  };
}
