const express = require('express');
const router = express.Router();
const { submitContact } = require('../controllers/contact.controller');

// Contact route
router.post('/', submitContact);

module.exports = router;
