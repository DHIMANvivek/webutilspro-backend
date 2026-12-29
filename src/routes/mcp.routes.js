const express = require('express');
const router = express.Router();
const mcpController = require('../controllers/mcp.controller');

// Connection management
// Connecting starts a command chosen by the caller on this machine, and there is
// no login. Keep it off on any public server unless it runs in a sandbox.
const requireMcpEnabled = (req, res, next) => {
    if (process.env.MCP_TESTER_ENABLED === 'true') return next();
    return res.status(503).json({
        success: false,
        message: 'MCP Tester is currently unavailable.'
    });
};

router.post('/connect', requireMcpEnabled, mcpController.connect);
router.post('/disconnect', mcpController.disconnect);
router.get('/status', mcpController.status);

// Get preset server configurations
router.get('/presets', mcpController.getPresets);

// Discovery endpoints
router.get('/capabilities', mcpController.getCapabilities);
router.get('/tools', mcpController.listTools);
router.get('/resources', mcpController.listResources);
router.get('/prompts', mcpController.listPrompts);

// Execution endpoints
router.post('/execute-tool', mcpController.executeTool);
router.post('/read-resource', mcpController.readResource);
router.post('/execute-prompt', mcpController.executePrompt);

// AI chat interface
router.post('/chat', mcpController.chat);

module.exports = router;
