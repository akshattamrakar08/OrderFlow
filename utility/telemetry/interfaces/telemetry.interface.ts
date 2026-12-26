export interface TelemetryOptions {
  serviceName: string;
  serviceVersion: string;
  /** Where the Prometheus /metrics endpoint listens. */
  metricsHost: string;
  metricsPort: number;
  /** When set, traces are exported to this OTLP/HTTP endpoint. */
  otlpEndpoint?: string;
}
