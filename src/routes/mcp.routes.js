const express = require('express');
const router = express.Router();
const mcpController = require('../controllers/mcp.controller');

// Connection management
router.post('/connect', mcpController.connect);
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
