const wooCommerceService = require('../../services/woocommerce.service');

/**
 * Get all customers
 */
exports.getCustomers = async (req, res, next) => {
    try {
        const params = {
            page: req.query.page || 1,
            per_page: req.query.per_page || 10,
            search: req.query.search || ''
        };

        const customers = await wooCommerceService.getCustomers(req.session, params);

        res.json({
            success: true,
            data: customers
        });
    } catch (error) {
        console.error('Get customers error:', error);
        next(error);
    }
};
