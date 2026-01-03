const express = require('express');
const router = express.Router();
const MediaController = require('../controllers/media.controller');

// Internal routes for Growth Hacking Media Engine
router.post('/generate-all', MediaController.generateAllMedia.bind(MediaController));
router.post('/generate-all-videos', MediaController.generateAllVideos.bind(MediaController));
router.post('/generate/:toolId', MediaController.generateSingleToolMedia.bind(MediaController));
router.post('/generate/:toolId/video', MediaController.generateSingleToolVideo.bind(MediaController));
router.get('/jobs', MediaController.getActiveJobs.bind(MediaController));
router.post('/sync', MediaController.syncJobsStatus.bind(MediaController));
router.post('/migrate', MediaController.migrateExistingImages.bind(MediaController));
router.get('/public-tools', MediaController.getPublicTools.bind(MediaController));
router.post('/touch-session', MediaController.touchHiggsfieldSession.bind(MediaController));

module.exports = router;
