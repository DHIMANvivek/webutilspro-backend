const WebhookBucket = require('../models/WebhookBucket');
const WebhookRequest = require('../models/WebhookRequest');
const { v4: uuidv4 } = require('uuid');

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

            // Save request details
            const newRequest = await WebhookRequest.create({
                bucketId,
                method: req.method,
                headers: req.headers,
                body: req.body,
                query: req.query,
                ip: req.ip || req.headers['x-forwarded-for']
            });

            // Emit via Socket.io
            const io = req.app.get('socketio');
            if (io) {
                io.to(bucketId).emit('new-request', newRequest);
            }

            res.status(200).json({ success: true, message: 'Request captured' });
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
                .limit(50);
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
