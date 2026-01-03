const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notification.controller');

// Project routes
router.post('/projects', notificationController.createProject);
router.get('/projects', notificationController.getProjects);
router.get('/projects/:projectId', notificationController.getProject);
router.put('/projects/:projectId', notificationController.updateProject);

// Public routes for widget
router.get('/config', notificationController.getFirebaseConfig);
router.post('/subscribe', notificationController.subscribe);
router.delete('/subscribe/:token', notificationController.unsubscribe);

// Protected routes (require API key)
router.get('/projects/:projectId/subscribers', notificationController.getSubscribers);
router.post('/send', notificationController.sendNotification);
router.get('/projects/:projectId/notifications', notificationController.getNotifications);
router.post('/track-click', notificationController.trackClick);
router.get('/projects/:projectId/analytics', notificationController.getAnalytics);

module.exports = router;
