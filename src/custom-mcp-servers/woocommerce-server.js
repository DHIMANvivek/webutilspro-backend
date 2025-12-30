#!/usr/bin/env node
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { CallToolRequestSchema, ListToolsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');
const WooCommerceAPI = require('woocommerce-api');

/**
 * Custom WooCommerce MCP Server
 * Managing products and orders via WooCommerce REST API
 */
class WooCommerceServer {
    constructor() {
        this.server = new Server(
            {
                name: 'woocommerce-server',
                version: '1.0.0',
            },
            {
                capabilities: {
                    tools: {},
                },
            }
        );

        // Initialize WooCommerce Client from Environment Variables
        const url = process.env.WOO_URL;
        const key = process.env.WOO_KEY;
        const secret = process.env.WOO_SECRET;

        if (url && key && secret) {
            this.woo = new WooCommerceAPI({
                url: url,
                consumerKey: key,
                consumerSecret: secret,
                wpAPI: true,
                version: 'wc/v3',
                queryStringAuth: true
            });
        } else {
            console.error('WooCommerce credentials missing from environment (WOO_URL, WOO_KEY, WOO_SECRET)');
        }

        this.setupHandlers();
        this.run();
    }

    setupHandlers() {
        // List Tools
        this.server.setRequestHandler(ListToolsRequestSchema, async () => {
            return {
                tools: [
                    {
                        name: 'list_products',
                        description: 'List products from WooCommerce store',
                        inputSchema: {
                            type: 'object',
                            properties: {
                                page: { type: 'number', description: 'Page number (default 1)' },
                                per_page: { type: 'number', description: 'Items per page (default 10)' },
                                search: { type: 'string', description: 'Search query' },
                                status: { type: 'string', description: 'Product status (publish, draft, etc)' }
                            },
                        },
                    },
                    {
                        name: 'get_product',
                        description: 'Get details of a single product',
                        inputSchema: {
                            type: 'object',
                            properties: {
                                id: { type: 'number', description: 'Product ID' }
                            },
                            required: ['id']
                        },
                    },
                    {
                        name: 'create_product',
                        description: 'Create a new product',
                        inputSchema: {
                            type: 'object',
                            properties: {
                                name: { type: 'string', description: 'Product name' },
                                type: { type: 'string', description: 'Product type (simple, variable, etc)' },
                                regular_price: { type: 'string', description: 'Product price' },
                                description: { type: 'string', description: 'Product description' },
                                short_description: { type: 'string', description: 'Short description' }
                            },
                            required: ['name', 'regular_price']
                        },
                    },
                    {
                        name: 'list_orders',
                        description: 'List orders from WooCommerce store',
                        inputSchema: {
                            type: 'object',
                            properties: {
                                page: { type: 'number', description: 'Page number (default 1)' },
                                per_page: { type: 'number', description: 'Items per page (default 10)' },
                                status: { type: 'string', description: 'Order status (pending, processing, etc)' }
                            },
                        },
                    },
                    {
                        name: 'get_order',
                        description: 'Get details of a single order',
                        inputSchema: {
                            type: 'object',
                            properties: {
                                id: { type: 'number', description: 'Order ID' }
                            },
                            required: ['id']
                        },
                    }
                ],
            };
        });

        // Call Tool
        this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
            if (!this.woo) {
                return {
                    content: [{ type: 'text', text: 'Error: WooCommerce credentials not configured. Please set WOO_URL, WOO_KEY, and WOO_SECRET.' }],
                    isError: true
                };
            }

            const { name, arguments: args } = request.params;

            try {
                let response;

                if (name === 'list_products') {
                    response = await this.makeRequest('GET', 'products', args);
                } else if (name === 'get_product') {
                    response = await this.makeRequest('GET', `products/${args.id}`);
                } else if (name === 'create_product') {
                    response = await this.makeRequest('POST', 'products', args);
                } else if (name === 'list_orders') {
                    response = await this.makeRequest('GET', 'orders', args);
                } else if (name === 'get_order') {
                    response = await this.makeRequest('GET', `orders/${args.id}`);
                } else {
                    throw new Error(`Unknown tool: ${name}`);
                }

                return {
                    content: [{ type: 'text', text: JSON.stringify(response, null, 2) }]
                };

            } catch (error) {
                return {
                    content: [{ type: 'text', text: `WooCommerce API Error: ${error.message}` }],
                    isError: true,
                };
            }
        });
    }

    makeRequest(method, endpoint, data = {}) {
        return new Promise((resolve, reject) => {
            const cb = (err, nData, res) => {
                if (err) return reject(err);
                try {
                    const parsed = JSON.parse(res);
                    resolve(parsed);
                } catch (e) {
                    reject(new Error('Invalid JSON response from WooCommerce'));
                }
            };

            if (method === 'GET') {
                // For GET, standard library puts data in query string automatically if passed as object? 
                // Actually woocommerce-api might need manual query string for GET.
                // Re-using common pattern:
                let path = endpoint;
                if (method === 'GET' && Object.keys(data).length > 0) {
                    const params = new URLSearchParams(data).toString();
                    path += `?${params}`;
                }
                this.woo.get(path, cb);
            } else if (method === 'POST') {
                this.woo.post(endpoint, data, cb);
            } else if (method === 'PUT') {
                this.woo.put(endpoint, data, cb);
            } else if (method === 'DELETE') {
                this.woo.delete(endpoint, cb);
            }
        });
    }

    async run() {
        const transport = new StdioServerTransport();
        await this.server.connect(transport);
        console.error('WooCommerce Server running on stdio');
    }
}

new WooCommerceServer();
