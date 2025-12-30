const wooCommerceService = require('../../services/woocommerce.service');

/**
 * Get all orders
 */
exports.getOrders = async (req, res, next) => {
    try {
        const params = {
            page: req.query.page || 1,
            per_page: req.query.per_page || 10,
            status: req.query.status || 'any'
        };

        const { orders, total } = await wooCommerceService.getOrdersWithTotal(req.session, params);

        res.json({
            success: true,
            data: orders,
            total: total
        });
    } catch (error) {
        console.error('Get orders error:', error);
        next(error);
    }
};

/**
 * Get single order
 */
exports.getOrder = async (req, res, next) => {
    try {
        const { id } = req.params;
        const order = await wooCommerceService.getOrder(req.session, id);

        res.json({
            success: true,
            data: order
        });
    } catch (error) {
        console.error('Get order error:', error);
        next(error);
    }
};

/**
 * Create order
 */
exports.createOrder = async (req, res, next) => {
    try {
        const orderData = req.body;

        // Basic validation
        if (!orderData.line_items || orderData.line_items.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'At least one line item is required'
            });
        }

        const order = await wooCommerceService.createOrder(req.session, orderData);

        res.json({
            success: true,
            message: 'Order created successfully',
            data: order
        });
    } catch (error) {
        console.error('Create order error:', error);
        next(error);
    }
};
