const express = require('express');
const router = express.Router();
const blogController = require('../controllers/blog.controller');

router.get('/', blogController.getAllPosts);
router.get('/:slug', blogController.getPostBySlug);

module.exports = router;
