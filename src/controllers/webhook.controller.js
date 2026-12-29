const WebhookBucket = require('../models/WebhookBucket');
const WebhookRequest = require('../models/WebhookRequest');
const { v4: uuidv4 } = require('uuid');
const keepNewest = require('../services/keep-newest.service');

/**
 * Some services only accept an address after it has repeated a code they sent.
 * Slack puts it into the body, Meta, Dropbox and Microsoft into the address.
 */
function challengeOf(query, raw) {
    const code = query['hub.challenge'] ?? query.challenge ?? query.validationToken;
    if (typeof code === 'string') return { text: code };
    if (!raw?.includes('url_verification')) return null;
    try {
        const { type, challenge } = JSON.parse(raw);
        return type === 'url_verification' && typeof challenge === 'string' ? { json: { challenge } } : null;
    } catch {
        return null;
    }
}

class WebhookController {
    /**
     * Create a new unique webhook bucket ID
     */
    async createBucket(req, res) {
        try {
            const bucketId = uuidv4();
            await WebhookBucket.create({ bucketId });
            res.status(201).json({ bucketId });
        } catch (error) {
            res.status(500).json({ error: 'Failed to create webhook bucket' });
        }
    }

    /**
     * Capture any incoming request to a specific bucket
     */
    async receiveWebhook(req, res) {
        const { bucketId } = req.params;
        try {
            // Check if bucket exists
            const bucket = await WebhookBucket.findOne({ bucketId });
            if (!bucket) {
                return res.status(404).json({ error: 'Bucket not found or expired' });
            }

            // The body is a Buffer, or an empty object when there was none.
            const raw = Buffer.isBuffer(req.body) && req.body.length ? req.body.toString('utf8') : undefined;
            const newRequest = await WebhookRequest.create({
                bucketId,
                method: req.method,
                headers: req.headers,
                raw,
                query: req.query,
                ip: req.ip || req.headers['x-forwarded-for']
            });

            // Emit via Socket.io
            const io = req.app.get('socketio');
            if (io) {
                io.to(bucketId).emit('new-request', newRequest);
            }

            keepNewest(WebhookRequest, bucketId);

            const challenge = challengeOf(req.query, raw);
            if (challenge?.text) return res.type('text/plain').send(challenge.text.slice(0, 1000));
            res.status(200).json(challenge?.json ?? { success: true, message: 'Request captured' });
        } catch (error) {
            res.status(500).json({ error: 'Failed to capture webhook' });
        }
    }

    /**
     * Get recent requests for a bucket
     */
    async getRequests(req, res) {
        const { bucketId } = req.params;
        try {
            const requests = await WebhookRequest.find({ bucketId })
                .sort({ receivedAt: -1 })
                .limit(50)
                .lean();
            res.json(requests);
        } catch (error) {
            res.status(500).json({ error: 'Failed to fetch requests' });
        }
    }

    /**
     * Clear all requests for a bucket
     */
    async clearRequests(req, res) {
        const { bucketId } = req.params;
        try {
            await WebhookRequest.deleteMany({ bucketId });
            res.json({ success: true });
        } catch (error) {
            res.status(500).json({ error: 'Failed to clear requests' });
        }
    }
}

module.exports = new WebhookController();
