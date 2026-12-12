// Red stub: signatures only, so the tests fail on behaviour, not on a missing file.

export interface FieldError {
  field: string;
  message: string;
}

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

export function resolveApiUrl(_value: string | undefined): string {
  throw new Error('Not implemented');
}

export interface ApiClientOptions {
  baseUrl: string;
  getToken: () => string | null;
  onUnauthorized?: (token: string) => void;
}

export interface ApiClient {
  get<T>(path: string): Promise<T>;
  post<T>(path: string, body?: unknown): Promise<T>;
  put<T>(path: string, body?: unknown): Promise<T>;
  delete<T>(path: string): Promise<T>;
}

export function createApiClient(_options: ApiClientOptions): ApiClient {
  const notImplemented = () => Promise.reject(new Error('Not implemented'));
  return { get: notImplemented, post: notImplemented, put: notImplemented, delete: notImplemented };
}
