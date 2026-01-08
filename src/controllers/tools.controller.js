const axios = require('axios');

class ToolsController {
    async ping(req, res) {
        const { url } = req.body;

        if (!url) {
            return res.status(400).json({ error: 'URL is required' });
        }

        const start = Date.now();
        try {
            // Use a short timeout to prevent hanging the server
            const response = await axios.get(url, {
                timeout: 5000,
                validateStatus: null // Don't throw on error status codes
            });

            const latency = Date.now() - start;

            res.json({
                status: response.status >= 200 && response.status < 400 ? 'up' : 'down',
                statusCode: response.status,
                latency,
                timestamp: new Date().toISOString()
            });
        } catch (error) {
            const latency = Date.now() - start;
            res.json({
                status: 'down',
                error: error.message,
                latency,
                timestamp: new Date().toISOString()
            });
        }
    }
}

module.exports = new ToolsController();
