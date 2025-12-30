const express = require('express');
const router = express.Router();
const authController = require('../controllers/woocommerce/auth.controller');
const productsController = require('../controllers/woocommerce/products.controller');
const ordersController = require('../controllers/woocommerce/orders.controller');
const customersController = require('../controllers/woocommerce/customers.controller');
const chatController = require('../controllers/woocommerce/chat.controller');
const { requireWooAuth } = require('../middleware/wooAuth');

// Authentication routes
router.post('/connect', authController.connect);
router.post('/disconnect', authController.disconnect);
router.get('/status', authController.status);

// AI Chat route (require authentication)
router.post('/chat', requireWooAuth, chatController.chat);

// Product routes (require authentication)
router.get('/products', requireWooAuth, productsController.getProducts);
router.get('/products/:id', requireWooAuth, productsController.getProduct);
router.post('/products', requireWooAuth, productsController.createProduct);
router.put('/products/:id', requireWooAuth, productsController.updateProduct);
router.delete('/products/:id', requireWooAuth, productsController.deleteProduct);

// Order routes (require authentication)
router.get('/orders', requireWooAuth, ordersController.getOrders);
router.get('/orders/:id', requireWooAuth, ordersController.getOrder);
router.post('/orders', requireWooAuth, ordersController.createOrder);

// Customer routes (require authentication)
router.get('/customers', requireWooAuth, customersController.getCustomers);

module.exports = router;
