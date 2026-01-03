const express = require('express');
const router = express.Router();
const MediaController = require('../controllers/media.controller');
const { requireAdmin } = require('../middleware/adminAuth');

// Internal routes for Growth Hacking Media Engine
// These are protected by x-admin-secret header
router.post('/generate-all', requireAdmin, MediaController.generateAllMedia.bind(MediaController));
router.post('/generate-all-videos', requireAdmin, MediaController.generateAllVideos.bind(MediaController));
router.post('/generate/:toolId', requireAdmin, MediaController.generateSingleToolMedia.bind(MediaController));
router.post('/generate/:toolId/video', requireAdmin, MediaController.generateSingleToolVideo.bind(MediaController));
router.get('/jobs', requireAdmin, MediaController.getActiveJobs.bind(MediaController));
router.post('/sync', requireAdmin, MediaController.syncJobsStatus.bind(MediaController));
router.post('/sync/:toolId', requireAdmin, MediaController.syncSpecificTool.bind(MediaController));
router.post('/regenerate-blog/:toolId', requireAdmin, MediaController.regenerateToolBlog.bind(MediaController));
router.post('/wallet', requireAdmin, MediaController.getWalletBalance.bind(MediaController));
router.post('/wallet/update', requireAdmin, MediaController.updateWalletBalance.bind(MediaController));
router.post('/touch-session', requireAdmin, MediaController.touchHiggsfieldSession.bind(MediaController));

// Public routes
router.get('/public-tools', MediaController.getPublicTools.bind(MediaController));

module.exports = router;
