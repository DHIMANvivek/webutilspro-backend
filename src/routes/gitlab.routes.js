const express = require('express');
const router = express.Router();
const gitlabController = require('../controllers/gitlab.controller');

// Auth routes
router.get('/auth/login', gitlabController.initiateOAuth);
router.get('/auth/callback', gitlabController.handleCallback);
router.get('/auth/status', gitlabController.getStatus);
router.post('/auth/logout', gitlabController.logout);

// Repository routes
router.get('/repos', gitlabController.getRepositories);
router.get('/repos/:repoId/analyze', gitlabController.analyzeRepository);
router.get('/repos/:repoId/commits/:sha', gitlabController.getCommitDetails);

module.exports = router;
