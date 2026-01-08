const express = require('express');
const router = express.Router();
const ToolsController = require('../controllers/tools.controller');

router.post('/ping', ToolsController.ping.bind(ToolsController));

module.exports = router;
