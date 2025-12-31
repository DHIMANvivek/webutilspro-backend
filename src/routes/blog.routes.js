const express = require('express');
const router = express.Router();
const blogController = require('../controllers/blog.controller');

router.get('/', blogController.getAllPosts);
router.get('/:slug', blogController.getPostBySlug);
router.post('/generate', blogController.generatePost);

module.exports = router;
