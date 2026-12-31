import { MAX_DETAIL_LENGTH } from './enums/notifications.enum';

const EMAIL_ADDRESS = /[^\s<>"']+@[^\s<>"']+/g;
const MASK = '***';

/** An error message safe to store: addresses hidden, length capped. */
export function safeDetail(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(EMAIL_ADDRESS, MASK).slice(0, MAX_DETAIL_LENGTH);
}
