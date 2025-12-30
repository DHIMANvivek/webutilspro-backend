const wooCommerceService = require('../../services/woocommerce.service');

/**
 * Get all products
 */
exports.getProducts = async (req, res, next) => {
    try {
        const params = {
            page: req.query.page || 1,
            per_page: req.query.per_page || 10,
            search: req.query.search || '',
            status: req.query.status || 'any'
        };

        const { products, total } = await wooCommerceService.getProductsWithTotal(req.session, params);

        res.json({
            success: true,
            data: products,
            total: total
        });
    } catch (error) {
        console.error('Get products error:', error);
        next(error);
    }
};

/**
 * Get single product
 */
exports.getProduct = async (req, res, next) => {
    try {
        const { id } = req.params;
        const product = await wooCommerceService.getProduct(req.session, id);

        res.json({
            success: true,
            data: product
        });
    } catch (error) {
        console.error('Get product error:', error);
        next(error);
    }
};

/**
 * Create product
 */
exports.createProduct = async (req, res, next) => {
    try {
        const productData = req.body;

        // Basic validation
        if (!productData.name) {
            return res.status(400).json({
                success: false,
                error: 'Product name is required'
            });
        }

        const product = await wooCommerceService.createProduct(req.session, productData);

        res.json({
            success: true,
            message: 'Product created successfully',
            data: product
        });
    } catch (error) {
        console.error('Create product error:', error);
        next(error);
    }
};

/**
 * Update product
 */
exports.updateProduct = async (req, res, next) => {
    try {
        const { id } = req.params;
        const productData = req.body;

        const product = await wooCommerceService.updateProduct(req.session, id, productData);

        res.json({
            success: true,
            message: 'Product updated successfully',
            data: product
        });
    } catch (error) {
        console.error('Update product error:', error);
        next(error);
    }
};

/**
 * Delete product
 */
exports.deleteProduct = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await wooCommerceService.deleteProduct(req.session, id);

        res.json({
            success: true,
            message: 'Product deleted successfully',
            data: result
        });
    } catch (error) {
        console.error('Delete product error:', error);
        next(error);
    }
};
