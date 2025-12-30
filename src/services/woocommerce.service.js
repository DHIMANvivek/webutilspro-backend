const WooCommerceAPI = require('woocommerce-api');
const encryptionService = require('./encryption.service');

/**
 * WooCommerce service
 * Handles all WooCommerce API interactions
 */
class WooCommerceService {
    /**
     * Create WooCommerce API client from session credentials
     */
    createClient(session) {
        if (!session.wooCredentials) {
            throw new Error('No WooCommerce credentials found in session');
        }

        // Decrypt credentials from session
        const credentials = encryptionService.decrypt(session.wooCredentials);

        // Create WooCommerce API client
        return new WooCommerceAPI({
            url: credentials.storeUrl,
            consumerKey: credentials.consumerKey,
            consumerSecret: credentials.consumerSecret,
            wpAPI: true,
            version: 'wc/v3',
            queryStringAuth: true // For HTTPS
        });
    }

    /**
     * Test connection to WooCommerce store
     */
    async testConnection(storeUrl, consumerKey, consumerSecret) {
        try {
            console.log('[WooCommerce] Testing connection to:', storeUrl);
            console.log('[WooCommerce] Using Consumer Key:', consumerKey.substring(0, 10) + '...');

            // Create WooCommerce API client with credentials
            const testClient = new WooCommerceAPI({
                url: storeUrl,
                consumerKey: consumerKey,
                consumerSecret: consumerSecret,
                wpAPI: true,
                version: 'wc/v3',
                queryStringAuth: true, // Use query string for HTTPS
                timeout: 30000 // 30 second timeout
            });

            console.log('[WooCommerce] Attempting to fetch products...');

            // Use products endpoint with limit to test connection
            // This works with standard read/write API keys (unlike system_status which requires admin)
            const response = await this.makeRequest(testClient, 'GET', 'products?per_page=1');

            console.log('[WooCommerce] ✅ Connection successful!');
            return { success: true, data: response };
        } catch (error) {
            console.error('[WooCommerce] ❌ Connection test failed:', error.message);
            console.error('[WooCommerce] Error stack:', error.stack);
            return {
                success: false,
                error: error.message || 'Failed to connect to WooCommerce store'
            };
        }
    }

    makeRequest(client, method, endpoint, data = null, includeHeaders = false) {
        return new Promise((resolve, reject) => {
            const callback = (err, data, res) => {
                if (err) {
                    // Log the actual error for debugging
                    console.error('[WooCommerce API] Error:', err);
                    console.error('[WooCommerce API] Error details:', {
                        message: err.message,
                        code: err.code,
                        statusCode: err.statusCode
                    });

                    // Provide user-friendly error messages
                    if (err.message && err.message.includes('401')) {
                        reject(new Error('Invalid WooCommerce API credentials. Please check your Consumer Key and Consumer Secret.'));
                    } else if (err.message && err.message.includes('404')) {
                        reject(new Error('WooCommerce REST API not found. Please ensure WooCommerce is installed, permalinks are set to "Post name" (not Plain), and the REST API is enabled.'));
                    } else if (err.message && (err.message.includes('ENOTFOUND') || err.message.includes('ECONNREFUSED'))) {
                        reject(new Error('Cannot connect to store. Please check your Store URL.'));
                    } else {
                        reject(new Error(err.message || 'WooCommerce API request failed'));
                    }
                    return;
                }

                // Check if response is valid JSON
                try {
                    const parsed = JSON.parse(res);

                    // Check for WooCommerce API errors
                    if (parsed.code && parsed.message) {
                        console.error('[WooCommerce API] API returned error:', parsed);
                        reject(new Error(parsed.message));
                        return;
                    }

                    // If headers are requested, return both data and headers
                    if (includeHeaders && data.headers) {
                        resolve({
                            data: parsed,
                            headers: data.headers
                        });
                    } else {
                        resolve(parsed);
                    }
                } catch (parseError) {
                    // Response is not JSON (likely HTML error page)
                    console.error('[WooCommerce API] ❌ Failed to parse response as JSON');
                    console.error('[WooCommerce API] Response preview:', res.substring(0, 500));
                    console.error('[WooCommerce API] Parse error:', parseError.message);

                    // Check if it looks like HTML
                    if (res.includes('<!DOCTYPE') || res.includes('<html')) {
                        reject(new Error('Received HTML instead of JSON. Common causes:\n' +
                            '1. Permalinks not set to "Post name" in WordPress Settings → Permalinks\n' +
                            '2. Security plugin blocking REST API\n' +
                            '3. .htaccess file issues\n' +
                            '4. URL redirects (HTTP → HTTPS)'));
                    } else {
                        reject(new Error('Invalid WooCommerce API response. Please check your store URL and ensure the WooCommerce REST API is enabled.'));
                    }
                }
            };

            if (method === 'GET') {
                client.get(endpoint, callback);
            } else if (method === 'POST') {
                client.post(endpoint, data, callback);
            } else if (method === 'PUT') {
                client.put(endpoint, data, callback);
            } else if (method === 'DELETE') {
                client.delete(endpoint, callback);
            }
        });
    }

    /**
     * Get products
     */
    async getProducts(session, params = {}) {
        const client = this.createClient(session);
        const queryString = new URLSearchParams(params).toString();
        const endpoint = queryString ? `products?${queryString}` : 'products';
        return await this.makeRequest(client, 'GET', endpoint);
    }

    /**
     * Get products with total count (for pagination)
     */
    async getProductsWithTotal(session, params = {}) {
        const client = this.createClient(session);
        const queryString = new URLSearchParams(params).toString();
        const endpoint = queryString ? `products?${queryString}` : 'products';
        const response = await this.makeRequest(client, 'GET', endpoint, null, true);

        // Extract total from headers
        const total = response.headers && response.headers['x-wp-total']
            ? parseInt(response.headers['x-wp-total'])
            : (response.data ? response.data.length : 0);

        return {
            products: response.data || response,
            total: total
        };
    }

    /**
     * Get single product
     */
    async getProduct(session, productId) {
        const client = this.createClient(session);
        return await this.makeRequest(client, 'GET', `products/${productId}`);
    }

    /**
     * Create product
     */
    async createProduct(session, productData) {
        const client = this.createClient(session);
        return await this.makeRequest(client, 'POST', 'products', productData);
    }

    /**
     * Update product
     */
    async updateProduct(session, productId, productData) {
        const client = this.createClient(session);
        return await this.makeRequest(client, 'PUT', `products/${productId}`, productData);
    }

    /**
     * Delete product
     */
    async deleteProduct(session, productId) {
        const client = this.createClient(session);
        return await this.makeRequest(client, 'DELETE', `products/${productId}`);
    }

    /**
     * Get orders
     */
    async getOrders(session, params = {}) {
        const client = this.createClient(session);
        const queryString = new URLSearchParams(params).toString();
        const endpoint = queryString ? `orders?${queryString}` : 'orders';
        return await this.makeRequest(client, 'GET', endpoint);
    }

    /**
     * Get orders with total count (for pagination)
     */
    async getOrdersWithTotal(session, params = {}) {
        const client = this.createClient(session);
        const queryString = new URLSearchParams(params).toString();
        const endpoint = queryString ? `orders?${queryString}` : 'orders';
        const response = await this.makeRequest(client, 'GET', endpoint, null, true);

        // Extract total from headers
        const total = response.headers && response.headers['x-wp-total']
            ? parseInt(response.headers['x-wp-total'])
            : (response.data ? response.data.length : 0);

        return {
            orders: response.data || response,
            total: total
        };
    }

    /**
     * Get single order
     */
    async getOrder(session, orderId) {
        const client = this.createClient(session);
        return await this.makeRequest(client, 'GET', `orders/${orderId}`);
    }

    /**
     * Create order
     */
    async createOrder(session, orderData) {
        const client = this.createClient(session);
        return await this.makeRequest(client, 'POST', 'orders', orderData);
    }

    /**
     * Get customers
     */
    async getCustomers(session, params = {}) {
        const client = this.createClient(session);
        const queryString = new URLSearchParams(params).toString();
        const endpoint = queryString ? `customers?${queryString}` : 'customers';
        return await this.makeRequest(client, 'GET', endpoint);
    }
}

module.exports = new WooCommerceService();
