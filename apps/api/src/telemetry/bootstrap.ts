import { startTelemetry } from '@utility/telemetry';
import { API_VERSION } from '../common/constants/api.constant';
import { loadAppConfig } from '../config/app-config';

// Imported first by main.ts, before any library the instrumentations need to patch.
startTelemetry({
  ...loadAppConfig(process.env).telemetry,
  serviceVersion: API_VERSION,
});
