const wooCommerceService = require('../../services/woocommerce.service');
const aiService = require('../../services/ai.service');

/**
 * Process chat message and execute WooCommerce operations
 */
exports.chat = async (req, res, next) => {
    try {
        const { message, history, loadMore, page, params: clientParams } = req.body;

        // Validation
        if (!message || typeof message !== 'string') {
            return res.status(400).json({
                success: false,
                error: 'Invalid message',
                message: 'Please provide a valid message'
            });
        }

        console.log(`[Chat] User message: "${message}"`, loadMore ? `(Load More - Page ${page})` : '');

        // Initialize AI model if needed (lazy loading)
        if (!aiService.isInitialized) {
            console.log('[Chat] First request - initializing AI model...');
            await aiService.initialize();
        }

        let intent, confidence, params;

        // If this is a "load more" request, reuse the previous params
        if (loadMore && clientParams) {
            intent = 'search_products'; // Load more only works for searches
            confidence = 1.0;
            params = { ...clientParams, page: page || 2, per_page: 10 }; // Default 10 per page
        } else {
            // Step 1: Classify intent
            ({ intent, confidence } = await aiService.classifyIntent(message));

            // Step 2: Extract parameters
            params = aiService.extractParameters(message, intent);

            // Add default pagination params for search queries
            if (intent === 'search_products' || intent === 'list_orders') {
                params.page = params.page || 1;
                params.per_page = params.per_page || 10;
            }
        }

        // Step 3: Execute WooCommerce operation based on intent
        let results = null;
        let responseMessage = '';
        let pagination = null;

        try {
            switch (intent) {
                case 'search_products':
                    const productResponse = await wooCommerceService.getProductsWithTotal(req.session, params);
                    results = productResponse.products;

                    // Calculate pagination info
                    const currentPage = params.page || 1;
                    const perPage = params.per_page || 10;
                    const currentCount = currentPage * perPage;
                    const hasMore = currentCount < productResponse.total;

                    pagination = {
                        total: productResponse.total,
                        currentCount: Math.min(currentCount, productResponse.total),
                        hasMore: hasMore,
                        page: currentPage,
                        searchQuery: message,
                        params: params
                    };

                    responseMessage = aiService.formatResponse(intent, results, params);
                    break;

                case 'get_product_details':
                    if (params.id) {
                        results = await wooCommerceService.getProduct(req.session, params.id);
                    } else {
                        // Search by SKU  
                        const products = await wooCommerceService.getProducts(req.session, { sku: params.sku });
                        results = products[0] || null;
                    }
                    responseMessage = aiService.formatResponse(intent, results);
                    break;

                case 'create_product':
                    if (!params.name || !params.regular_price) {
                        return res.status(400).json({
                            success: false,
                            error: 'Missing required fields',
                            message: 'Please provide product name and price. Example: "Create product Blue Hoodie for $50"'
                        });
                    }
                    results = await wooCommerceService.createProduct(req.session, params);
                    responseMessage = aiService.formatResponse(intent, results);
                    break;

                case 'update_product':
                    if (!params.id) {
                        return res.status(400).json({
                            success: false,
                            error: 'Missing product ID',
                            message: 'Please specify which product to update. Example: "Update product #123 price to $40"'
                        });
                    }
                    // Remove id from params before updating
                    const { id, ...updateData } = params;
                    results = await wooCommerceService.updateProduct(req.session, id, updateData);
                    responseMessage = aiService.formatResponse(intent, results);
                    break;

                case 'delete_product':
                    if (!params.id) {
                        return res.status(400).json({
                            success: false,
                            error: 'Missing product ID',
                            message: 'Please specify which product to delete. Example: "Delete product #123"'
                        });
                    }
                    results = await wooCommerceService.deleteProduct(req.session, params.id);
                    responseMessage = aiService.formatResponse(intent, results);
                    break;

                case 'list_orders':
                    results = await wooCommerceService.getOrders(req.session, params);
                    responseMessage = aiService.formatResponse(intent, results);
                    break;

                case 'get_order_details':
                    if (!params.id) {
                        return res.status(400).json({
                            success: false,
                            error: 'Missing order ID',
                            message: 'Please specify which order to view. Example: "Show order #123"'
                        });
                    }
                    results = await wooCommerceService.getOrder(req.session, params.id);
                    responseMessage = aiService.formatResponse(intent, results);
                    break;

                default:
                    return res.status(400).json({
                        success: false,
                        error: 'Unknown intent',
                        message: `I'm not sure how to "${message}". Try: "Get all products", "Create product", "Show orders"`
                    });
            }

            // Success response
            res.json({
                success: true,
                message: responseMessage,
                data: results,
                intent: intent,
                confidence: confidence,
                params: params,
                pagination: pagination // Include pagination info if available
            });

        } catch (wooError) {
            console.error('[Chat] WooCommerce operation failed:', wooError);
            res.status(500).json({
                success: false,
                error: 'Operation failed',
                message: wooError.message || 'Failed to execute WooCommerce operation'
            });
        }

    } catch (error) {
        console.error('[Chat] Error:', error);
        next(error);
    }
};
