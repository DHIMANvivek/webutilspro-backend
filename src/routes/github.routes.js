const express = require('express');
const router = express.Router();
const githubController = require('../controllers/github.controller');

/**
 * GitHub Routes
 * All routes for Git Insights tool
 */

// OAuth endpoints
router.get('/auth/login', githubController.initiateOAuth);
router.get('/auth/callback', githubController.handleCallback);
router.get('/auth/status', githubController.getStatus);
router.post('/auth/logout', githubController.logout);

// Repository endpoints
router.get('/repos', githubController.getRepositories);
router.get('/repos/:owner/:repo/commits', githubController.getCommits);
router.get('/repos/:owner/:repo/commits/:ref', githubController.getCommitDetails);
router.get('/repos/:owner/:repo/compare/:base...:head', githubController.compareCommits);
router.get('/repos/:owner/:repo/prs', githubController.getPullRequests);
router.get('/repos/:owner/:repo/branches', githubController.getBranches);
router.get('/repos/:owner/:repo/analyze', githubController.analyzeRepository);

// Rate limit
router.get('/rate-limit', githubController.getRateLimit);

module.exports = router;
