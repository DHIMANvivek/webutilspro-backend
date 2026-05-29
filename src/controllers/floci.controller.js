const WebhookRequest = require('../models/WebhookRequest');
const flociService = require('../services/floci.service');

class FlociController {
    async status(req, res) {
        try {
            const status = await flociService.getStatus();
            res.json(status);
        } catch (error) {
            res.status(500).json({ error: 'Failed to check Floci status' });
        }
    }

    async blueprint(req, res) {
        try {
            res.json(flociService.getBlueprint());
        } catch (error) {
            res.status(500).json({ error: 'Failed to load Floci blueprint' });
        }
    }

    async createSession(req, res) {
        try {
            const session = flociService.createSession();
            res.status(201).json(session);
        } catch (error) {
            res.status(500).json({ error: 'Failed to create Floci session' });
        }
    }

    async getSession(req, res) {
        try {
            const session = flociService.getSession(req.params.sessionId);
            if (!session) {
                return res.status(404).json({ error: 'Session not found or expired' });
            }

            res.json(session);
        } catch (error) {
            res.status(500).json({ error: 'Failed to load Floci session' });
        }
    }

    async replayWebhook(req, res) {
        try {
            const { requestId, sessionId, target } = req.body;

            if (!requestId || !sessionId) {
                return res.status(400).json({ error: 'requestId and sessionId are required' });
            }

            const session = flociService.getSession(sessionId);
            if (!session) {
                return res.status(404).json({ error: 'Session not found or expired' });
            }

            const request = await WebhookRequest.findById(requestId).lean();
            if (!request) {
                return res.status(404).json({ error: 'Webhook request not found' });
            }

            const plan = flociService.buildReplayPlan({ target, request, session });
            res.json(plan);
        } catch (error) {
            res.status(500).json({ error: 'Failed to build webhook replay plan' });
        }
    }

    async executeCommand(req, res) {
        try {
            const { sessionId, command } = req.body;

            if (!sessionId || !command) {
                return res.status(400).json({ error: 'sessionId and command are required' });
            }

            const result = await flociService.executeTerminalCommand(sessionId, command);
            res.json(result);
        } catch (error) {
            res.status(400).json({ error: error.message || 'Failed to execute lab command' });
        }
    }

    async createBucket(req, res) {
        try {
            const { sessionId, bucketName } = req.body;

            if (!sessionId || !bucketName) {
                return res.status(400).json({ error: 'sessionId and bucketName are required' });
            }

            const result = await flociService.createBucket(sessionId, bucketName);
            res.status(201).json(result);
        } catch (error) {
            res.status(400).json({ error: error.message || 'Failed to create bucket' });
        }
    }

    async listBuckets(req, res) {
        try {
            const { sessionId } = req.query;

            if (!sessionId) {
                return res.status(400).json({ error: 'sessionId is required' });
            }

            const result = await flociService.listBuckets(sessionId);
            res.json(result);
        } catch (error) {
            res.status(400).json({ error: error.message || 'Failed to list buckets' });
        }
    }
}

module.exports = new FlociController();
