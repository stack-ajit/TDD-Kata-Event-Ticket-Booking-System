import { ApiError } from '../api/client';

export type FieldErrors<F extends string> = Partial<Record<F, string>>;

/** A practical email check for the form; the server makes the final decision. */
export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Splits an API error into messages for known fields and one message for
 * the whole form. Field details the form has no input for, and errors with
 * no details, become the form message.
 */
export function apiErrorMessages<F extends string>(
  error: unknown,
  fields: readonly F[],
): { fieldErrors: FieldErrors<F>; formError: string | null } {
  if (!(error instanceof ApiError)) {
    return { fieldErrors: {}, formError: 'Something went wrong. Please try again.' };
  }
  const fieldErrors: FieldErrors<F> = {};
  for (const detail of error.details) {
    const field = fields.find((name) => name === detail.field);
    if (field && !fieldErrors[field]) fieldErrors[field] = detail.message;
  }
  const allPlaced =
    error.details.length > 0 && Object.keys(fieldErrors).length === error.details.length;
  return { fieldErrors, formError: allPlaced ? null : error.message };
}

/** The sign-up limits, the same as the backend's (bcrypt reads only 72 bytes). */
export const PASSWORD_MIN_CHARACTERS = 8;
export const PASSWORD_MAX_BYTES = 72;
export const NAME_MAX_LENGTH = 100;

/** Characters as a person counts them: an emoji is one, not two. */
export const characterCount = (value: string) => Array.from(value).length;

export const utf8Bytes = (value: string) => new TextEncoder().encode(value).length;
