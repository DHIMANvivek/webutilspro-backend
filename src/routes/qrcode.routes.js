const express = require('express');
const router = express.Router();
const qrcodeController = require('../controllers/qrcode.controller');

router.post('/upload', qrcodeController.uploadImage);

module.exports = router;
