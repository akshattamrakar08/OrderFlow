import { startTelemetry } from './tracing';

// Imported first by main.ts, before any library the instrumentations need to patch.
startTelemetry();
