/**
 * Middleware to verify WooCommerce session exists
 */
exports.requireWooAuth = (req, res, next) => {
    if (!req.session || !req.session.wooCredentials) {
        return res.status(401).json({
            success: false,
            error: 'Not connected to WooCommerce store',
            message: 'Please connect your WooCommerce store first'
        });
    }
    next();
};

/**
 * Middleware to verify session is active
 */
exports.requireSession = (req, res, next) => {
    if (!req.session) {
        return res.status(401).json({
            success: false,
            error: 'No session found',
            message: 'Session expired. Please reconnect.'
        });
    }
    next();
};
