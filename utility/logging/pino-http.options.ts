import { LOG_LEVEL } from './logging.enum';

export interface PinoHttpOptionsInput {
  level: LOG_LEVEL;
  /** Request paths that are not logged (health checks, metrics). */
  ignorePaths?: string[];
}

/**
 * Pino HTTP options shared by every app: JSON logs, secrets redacted, noisy paths skipped.
 * Trace and span ids are added by the OpenTelemetry Pino instrumentation.
 */
export function buildPinoHttpOptions({ level, ignorePaths = [] }: PinoHttpOptionsInput) {
  const ignored = new Set(ignorePaths);
  return {
    level,
    redact: {
      paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
      censor: '[redacted]',
    },
    autoLogging: { ignore: (req: { url?: string }) => ignored.has(req.url ?? '') },
  };
}
