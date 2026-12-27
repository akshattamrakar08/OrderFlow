// OpenTelemetry setup shared by every app. Nothing runs on import; `startTelemetry(options)` does.
// Each app calls it from a bootstrap file imported FIRST in main.ts, so the instrumentations can
// patch libraries before they load.
import { CompositePropagator, W3CTraceContextPropagator } from '@opentelemetry/core';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { AWSXRayIdGenerator } from '@opentelemetry/id-generator-aws-xray';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { GraphQLInstrumentation } from '@opentelemetry/instrumentation-graphql';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { IORedisInstrumentation } from '@opentelemetry/instrumentation-ioredis';
import { MySQL2Instrumentation } from '@opentelemetry/instrumentation-mysql2';
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core';
import { PinoInstrumentation } from '@opentelemetry/instrumentation-pino';
import { AWSXRayPropagator } from '@opentelemetry/propagator-aws-xray';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import type { TelemetryOptions } from './interfaces/telemetry.interface';

let sdk: NodeSDK | undefined;

/**
 * Starts tracing, logs and metrics. Reads no environment variables; the app passes validated options.
 * Traces and logs go to the collector at `otlpEndpoint` (ADOT, which forwards them to X-Ray and
 * CloudWatch Logs); metrics are pulled by Prometheus.
 */
export function startTelemetry(telemetry: TelemetryOptions): void {
  const otlpBase = telemetry.otlpEndpoint?.replace(/\/$/, '');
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
    traceExporter: otlpBase ? new OTLPTraceExporter({ url: `${otlpBase}/v1/traces` }) : undefined,
    // Log records (Pino lines, via the Pino instrumentation) are exported with their trace ids.
    logRecordProcessors: otlpBase
      ? [
          new BatchLogRecordProcessor({
            exporter: new OTLPLogExporter({ url: `${otlpBase}/v1/logs` }),
          }),
        ]
      : [],
    // X-Ray trace ids start with a timestamp; real X-Ray rejects ids that do not.
    idGenerator: new AWSXRayIdGenerator(),
    textMapPropagator: new CompositePropagator({
      propagators: [new W3CTraceContextPropagator(), new AWSXRayPropagator()],
    }),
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

/**
 * Sends everything still buffered (spans, log records) to the collector, then stops telemetry and
 * the metrics endpoint. Call it last, after the app has closed: pass it as `afterClose` to
 * `setupGracefulShutdown`.
 */
export async function shutdownTelemetry(): Promise<void> {
  await sdk?.shutdown();
}
