import { opentelemetry } from "@elysia/opentelemetry";
import { metrics } from "@opentelemetry/api";
import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-proto";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import {
  MeterProvider,
  PeriodicExportingMetricReader,
} from "@opentelemetry/sdk-metrics";
import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-node";

import { useMeter } from "./metrics";
import { serviceName } from "./serviceName";

type Environment = Record<string, string | undefined>;

/**
 * Exports metrics (to Prometheus) and returns the plugin exporting traces (to
 * Tempo), both through the collector. Only the server starts telemetry: tests
 * and scripts export nothing.
 */
export function startTelemetry(env: Environment) {
  useMeter(serviceName(env));
  metrics.setGlobalMeterProvider(
    new MeterProvider({
      readers: [
        new PeriodicExportingMetricReader({
          exporter: new OTLPMetricExporter({
            url: env.OTEL_EXPORTER_OTLP_METRICS_ENDPOINT,
          }),
          exportIntervalMillis: 5000,
        }),
      ],
    }),
  );
  return opentelemetry({
    serviceName: serviceName(env),
    spanProcessors: [
      new BatchSpanProcessor(
        new OTLPTraceExporter({ url: env.OTEL_EXPORTER_OTLP_TRACES_ENDPOINT }),
      ),
    ],
  });
}
