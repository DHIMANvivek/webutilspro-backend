/**
 * Middleware to verify admin access using a secret header
 */
exports.requireAdmin = (req, res, next) => {
    // The default is only for your own computer. A live server without ADMIN_SECRET lets nobody in.
    const adminSecret = process.env.ADMIN_SECRET || (process.env.NODE_ENV === 'production' ? null : 'dev-secret-123');
    const providedSecret = req.headers['x-admin-secret'];

    if (!adminSecret || !providedSecret || providedSecret !== adminSecret) {
        console.warn('[AdminAuth] Unauthorized access attempt');
        return res.status(403).json({
            success: false,
            error: 'Forbidden',
            message: 'You do not have permission to access this resource'
        });
    }

    next();
};
