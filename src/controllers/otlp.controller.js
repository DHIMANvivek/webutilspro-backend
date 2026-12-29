const WebhookBucket = require('../models/WebhookBucket');
const OtlpCapture = require('../models/OtlpCapture');
const { v4: uuidv4 } = require('uuid');
const keepNewest = require('../services/keep-newest.service');

function readAnyValue(value = {}) {
    if (Object.prototype.hasOwnProperty.call(value, 'stringValue')) return value.stringValue;
    if (Object.prototype.hasOwnProperty.call(value, 'intValue')) return Number(value.intValue);
    if (Object.prototype.hasOwnProperty.call(value, 'doubleValue')) return Number(value.doubleValue);
    if (Object.prototype.hasOwnProperty.call(value, 'boolValue')) return Boolean(value.boolValue);
    if (Object.prototype.hasOwnProperty.call(value, 'bytesValue')) return value.bytesValue;
    if (value.arrayValue) return (value.arrayValue.values || []).map(readAnyValue);
    if (value.kvlistValue) return attributesToObject(value.kvlistValue.values || []);
    return value;
}

function attributesToObject(attributes = []) {
    return attributes.reduce((acc, attribute) => {
        acc[attribute.key] = readAnyValue(attribute.value);
        return acc;
    }, {});
}

function decodeStatus(status = {}) {
    const codeMap = {
        0: 'UNSET',
        1: 'OK',
        2: 'ERROR'
    };

    return {
        code: codeMap[status.code] || status.code || 'UNSET',
        message: status.message || ''
    };
}

function normalizeSpan(span, resource, scope) {
    const attributes = attributesToObject(span.attributes || []);
    const events = (span.events || []).map((event) => ({
        name: event.name || 'event',
        timeUnixNano: event.timeUnixNano,
        attributes: attributesToObject(event.attributes || [])
    }));
    const links = (span.links || []).map((link) => ({
        traceId: link.traceId,
        spanId: link.spanId,
        attributes: attributesToObject(link.attributes || [])
    }));
    const start = Number(span.startTimeUnixNano || 0);
    const end = Number(span.endTimeUnixNano || 0);

    return {
        traceId: span.traceId,
        spanId: span.spanId,
        parentSpanId: span.parentSpanId || null,
        name: span.name || '(unnamed span)',
        kind: span.kind || 'SPAN_KIND_UNSPECIFIED',
        startTimeUnixNano: span.startTimeUnixNano,
        endTimeUnixNano: span.endTimeUnixNano,
        durationMs: start && end ? Math.max(0, (end - start) / 1_000_000) : null,
        status: decodeStatus(span.status || {}),
        attributes,
        events,
        links,
        resource,
        scope
    };
}

function decodeOtlpJson(body) {
    const resourceSpans = body?.resourceSpans || [];
    const spans = [];
    const resources = [];

    resourceSpans.forEach((resourceSpan, resourceIndex) => {
        const resource = attributesToObject(resourceSpan.resource?.attributes || []);
        resources.push({ index: resourceIndex, attributes: resource });

        const scopeSpans = resourceSpan.scopeSpans || resourceSpan.instrumentationLibrarySpans || [];
        scopeSpans.forEach((scopeSpan) => {
            const scope = {
                name: scopeSpan.scope?.name || scopeSpan.instrumentationLibrary?.name || '',
                version: scopeSpan.scope?.version || scopeSpan.instrumentationLibrary?.version || ''
            };

            (scopeSpan.spans || []).forEach((span) => {
                spans.push(normalizeSpan(span, resource, scope));
            });
        });
    });

    const errors = spans.filter((span) => span.status.code === 'ERROR').length;
    const services = [...new Set(resources.map((resource) => resource.attributes['service.name']).filter(Boolean))];

    return {
        summary: {
            spans: spans.length,
            resources: resources.length,
            services,
            errors
        },
        spans,
        resources
    };
}

function getAuthorizationType(headers = {}) {
    const authorization = headers.authorization || headers.Authorization;
    if (!authorization) return 'none';
    if (/^basic\s+/i.test(authorization)) return 'basic';
    if (/^bearer\s+/i.test(authorization)) return 'bearer';
    return 'custom';
}

function getBody(req) {
    if (Buffer.isBuffer(req.body)) {
        return req.body;
    }
    return req.body;
}

class OtlpController {
    async createBucket(req, res) {
        try {
            const bucketId = uuidv4();
            await WebhookBucket.create({ bucketId });
            res.status(201).json({ bucketId });
        } catch (error) {
            res.status(500).json({ error: 'Failed to create OTLP bucket' });
        }
    }

    async receive(req, res) {
        const { bucketId } = req.params;

        try {
            const bucket = await WebhookBucket.findOne({ bucketId });
            if (!bucket) {
                return res.status(404).json({ error: 'OTLP bucket not found or expired' });
            }

            const contentType = req.headers['content-type'] || '';
            const body = getBody(req);
            let decoded = null;
            let raw = null;

            if (contentType.includes('json') && body && typeof body === 'object' && !Buffer.isBuffer(body)) {
                decoded = decodeOtlpJson(body);
                raw = body;
            } else if (Buffer.isBuffer(body)) {
                raw = {
                    format: 'binary',
                    byteLength: body.length,
                    base64Preview: body.toString('base64').slice(0, 600),
                    note: 'Binary protobuf payload captured. JSON OTLP payloads are decoded into spans in this MVP.'
                };
            } else {
                raw = body || {};
            }

            const capture = await OtlpCapture.create({
                bucketId,
                signal: req.path.includes('/metrics') ? 'metrics' : req.path.includes('/logs') ? 'logs' : 'traces',
                transport: 'http',
                contentType,
                authorizationType: getAuthorizationType(req.headers),
                decoded,
                raw,
                headers: req.headers,
                query: req.query,
                ip: req.ip || req.headers['x-forwarded-for']
            });

            const io = req.app.get('socketio');
            if (io) {
                io.to(bucketId).emit('new-otlp-export', capture);
            }

            keepNewest(OtlpCapture, bucketId);

            res.status(200).json({ partialSuccess: {} });
        } catch (error) {
            res.status(500).json({ error: 'Failed to capture OTLP payload' });
        }
    }

    async getCaptures(req, res) {
        const { bucketId } = req.params;

        try {
            const captures = await OtlpCapture.find({ bucketId })
                .sort({ receivedAt: -1 })
                .limit(50);
            res.json(captures);
        } catch (error) {
            res.status(500).json({ error: 'Failed to fetch OTLP captures' });
        }
    }

    async clearCaptures(req, res) {
        const { bucketId } = req.params;

        try {
            await OtlpCapture.deleteMany({ bucketId });
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: 'Failed to clear OTLP captures' });
        }
    }

    async closeBucket(req, res) {
        const { bucketId } = req.params;

        try {
            await OtlpCapture.deleteMany({ bucketId });
            await WebhookBucket.deleteOne({ bucketId });
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: 'Failed to close OTLP bucket' });
        }
    }
}

module.exports = new OtlpController();
