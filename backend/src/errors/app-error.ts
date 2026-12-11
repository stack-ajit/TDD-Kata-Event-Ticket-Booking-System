/** One field-level problem, used mainly for validation errors. */
export interface ErrorDetail {
  field: string;
  message: string;
}

/**
 * An expected, client-facing error. Services throw it; the error handler
 * turns it into { error: { code, message, details } } with the given status.
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details: ErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'AppError';
  }
}
