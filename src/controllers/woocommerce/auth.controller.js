const wooCommerceService = require('../../services/woocommerce.service');
const encryptionService = require('../../services/encryption.service');

/**
 * Connect to WooCommerce stores
 */
exports.connect = async (req, res, next) => {
    try {
        const { storeUrl, consumerKey, consumerSecret } = req.body;

        // Validation
        if (!storeUrl || !consumerKey || !consumerSecret) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields',
                message: 'Store URL, Consumer Key, and Consumer Secret are required'
            });
        }

        // Validate store URL format
        try {
            new URL(storeUrl);
        } catch {
            return res.status(400).json({
                success: false,
                error: 'Invalid store URL',
                message: 'Please provide a valid store URL (e.g., https://yourstore.com)'
            });
        }

        // Test connection
        console.log('Testing WooCommerce connection...');
        const testResult = await wooCommerceService.testConnection(
            storeUrl,
            consumerKey,
            consumerSecret
        );

        if (!testResult.success) {
            console.error('WooCommerce connection test failed:', testResult.error);
            return res.status(401).json({
                success: false,
                error: testResult.error,
                message: testResult.error
            });
        }

        // Encrypt credentials
        const encryptedCredentials = encryptionService.encrypt({
            storeUrl,
            consumerKey,
            consumerSecret
        });

        // Store encrypted credentials in session (memory only!)
        req.session.wooCredentials = encryptedCredentials;
        req.session.wooStoreUrl = storeUrl; // Store URL (not sensitive) for display

        console.log('✅ WooCommerce connection established');

        res.json({
            success: true,
            message: 'Successfully connected to WooCommerce store',
            data: {
                storeUrl: storeUrl,
                connected: true
            }
        });
    } catch (error) {
        console.error('WooCommerce connection error:', error);
        next(error);
    }
};

/**
 * Disconnect from WooCommerce store
 */
exports.disconnect = async (req, res, next) => {
    try {
        // Clear WooCommerce credentials from session
        delete req.session.wooCredentials;
        delete req.session.wooStoreUrl;

        console.log('✅ WooCommerce disconnected');

        res.json({
            success: true,
            message: 'Disconnected from WooCommerce store'
        });
    } catch (error) {
        console.error('WooCommerce disconnect error:', error);
        next(error);
    }
};

/**
 * Get connection status
 */
exports.status = async (req, res) => {
    const isConnected = !!(req.session && req.session.wooCredentials);

    res.json({
        success: true,
        data: {
            connected: isConnected,
            storeUrl: req.session?.wooStoreUrl || null
        }
    });
};
