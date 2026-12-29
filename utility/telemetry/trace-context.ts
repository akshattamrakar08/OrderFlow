import { context, defaultTextMapSetter } from '@opentelemetry/api';
import { W3CTraceContextPropagator } from '@opentelemetry/core';

/** The W3C `traceparent` of the active span, to store with work that runs later. */
export function currentTraceparent(): string | undefined {
  const carrier: { traceparent?: string } = {};
  new W3CTraceContextPropagator().inject(context.active(), carrier, defaultTextMapSetter);
  return carrier.traceparent;
}
