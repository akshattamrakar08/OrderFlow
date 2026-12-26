// OpenTelemetry setup shared by every app. Nothing runs on import; `startTelemetry(options)` does.
// Each app calls it from a bootstrap file imported FIRST in main.ts, so the instrumentations can
// patch libraries before they load.
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { GraphQLInstrumentation } from '@opentelemetry/instrumentation-graphql';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { MySQL2Instrumentation } from '@opentelemetry/instrumentation-mysql2';
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core';
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import type { TelemetryOptions } from './interfaces/telemetry.interface';

let sdk: NodeSDK | undefined;

/** Starts tracing and metrics. Reads no environment variables; the app passes validated options. */
export function startTelemetry(telemetry: TelemetryOptions): void {
  sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: telemetry.serviceName,
      [ATTR_SERVICE_VERSION]: telemetry.serviceVersion,
    }),
    // Metrics are pulled by Prometheus from http://<metricsHost>:<metricsPort>/metrics.
    metricReaders: [
      new PrometheusExporter({ host: telemetry.metricsHost, port: telemetry.metricsPort }),
    ],
    // Spans always exist (they correlate logs and errors); they are exported only if configured.
    traceExporter: telemetry.otlpEndpoint
      ? new OTLPTraceExporter({ url: `${telemetry.otlpEndpoint.replace(/\/$/, '')}/v1/traces` })
      : undefined,
    instrumentations: [
      new HttpInstrumentation(),
      new ExpressInstrumentation(),
      new NestInstrumentation(),
      new GraphQLInstrumentation({ mergeItems: true }),
      new MySQL2Instrumentation(),
      new IORedisInstrumentation(),
      new PinoInstrumentation(), // adds trace_id and span_id to every log line
    ],
  });

  sdk.start();
}

/** Flushes pending telemetry and stops the metrics endpoint. Call last during shutdown. */
export async function shutdownTelemetry(): Promise<void> {
  await sdk?.shutdown();
}
