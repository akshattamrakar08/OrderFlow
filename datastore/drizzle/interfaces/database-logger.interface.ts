export interface DatabaseLogger {
  debug(context: Record<string, unknown>, message: string): void;
  warn(context: Record<string, unknown>, message: string): void;
  error(context: Record<string, unknown>, message: string): void;
}

export const NO_LOGGER: DatabaseLogger = {
  debug: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};
