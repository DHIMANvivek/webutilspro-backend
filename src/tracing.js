require('dotenv').config();

const { NodeSDK } = require('@opentelemetry/sdk-node');
const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');
const { getNodeAutoInstrumentations } = require('@opentelemetry/auto-instrumentations-node');

const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME || 'webutilspro-backend',
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [getNodeAutoInstrumentations()]
});

try {
    Promise.resolve(sdk.start())
        .then(() => {
            console.log('[otel] OpenTelemetry tracing started');
        })
        .catch((error) => {
            console.error('[otel] Failed to start OpenTelemetry tracing:', error);
        });
} catch (error) {
    console.error('[otel] Failed to start OpenTelemetry tracing:', error);
}

async function shutdown(signal) {
    try {
        await sdk.shutdown();
        console.log(`[otel] OpenTelemetry tracing stopped after ${signal}`);
    } catch (error) {
        console.error('[otel] Failed to stop OpenTelemetry tracing:', error);
    }
}

process.once('SIGINT', () => {
    void shutdown('SIGINT').finally(() => process.exit(0));
});

process.once('SIGTERM', () => {
    void shutdown('SIGTERM').finally(() => process.exit(0));
});