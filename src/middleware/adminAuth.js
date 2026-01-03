/**
 * Middleware to verify admin access using a secret header
 */
exports.requireAdmin = (req, res, next) => {
    const adminSecret = process.env.ADMIN_SECRET || 'dev-secret-123';
    const providedSecret = req.headers['x-admin-secret'];

    if (!providedSecret || providedSecret !== adminSecret) {
        console.warn(`[AdminAuth] Unauthorized access attempt from ${req.ip}`);
        return res.status(403).json({
            success: false,
            error: 'Forbidden',
            message: 'You do not have permission to access this resource'
        });
    }

    next();
};
