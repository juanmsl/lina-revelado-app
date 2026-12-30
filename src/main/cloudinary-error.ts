/**
 * The Cloudinary SDK does not reject with an Error but with plain objects, in several shapes: `{ error: { message,
 * http_code } }` (Admin API), `{ message, http_code }` (uploads and unexpected answers) or an Error inside `message`
 * (a connection cut halfway). Reading `.message` gives "undefined" in the first one, and any of them reaches the
 * window as "[object Object]". Pure, so it is tested without Cloudinary.
 */
type Rejection = { error?: unknown; message?: unknown; http_code?: number };

export class CloudinaryError extends Error {
  readonly status: number | null;

  constructor(message: string, status: number | null) {
    super(message);
    this.name = 'CloudinaryError';
    this.status = status;
  }
}

/** The reason in whatever was thrown, as text for the user. */
export const errorText = (error: unknown): string => {
  if (typeof error === 'string' && error) return error;

  if (error && typeof error === 'object') {
    const { error: inner, message } = error as Rejection;

    if (inner) return errorText(inner);

    if (message) return errorText(message);
  }

  return 'Cloudinary no dio un motivo';
};

const statusOf = (error: unknown): number | null => {
  const { error: inner, http_code: status } = (error ?? {}) as Rejection;

  return status ?? (inner ? statusOf(inner) : null);
};

/** Waits for a call of the SDK; if it fails, throws a real Error with its reason. Every call goes through here. */
export const ask = async <T>(call: Promise<T>): Promise<T> => {
  try {
    return await call;
  } catch (error) {
    throw new CloudinaryError(errorText(error), statusOf(error));
  }
};
