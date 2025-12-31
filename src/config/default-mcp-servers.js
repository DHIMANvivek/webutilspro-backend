/**
 * Default MCP Server Presets
 * These servers require no API keys or environment variables
 */

module.exports = {
    presets: [
        {
            id: 'time-server',
            name: 'Time Server',
            description: 'Get current time and timezone information (Local)',
            command: 'node',
            args: ['src/custom-mcp-servers/time-server.js'],
            env: {},
            requiresAuth: false,
            category: 'utility',
            tags: ['time', 'date', 'timezone', 'free', 'no-setup', 'local'],
            icon: '⏰',
            features: [
                'Current time',
                'Timezone conversion',
                'Date formatting',
                'Zero dependencies'
            ]
        },
        {
            id: 'weather-server',
            name: 'Weather Server',
            description: 'Real-time weather data and forecasts',
            command: 'npx',
            args: ['-y', '@dangahagan/weather-mcp@latest'],
            env: {},
            requiresAuth: false,
            category: 'Information',
            tags: ['Weather', 'Real-time'],
            icon: '🌤️',
            features: ['Current Weather', 'Forecasts', 'Location Search']
        },
        {
            id: 'woocommerce-server',
            name: 'WooCommerce Manager',
            description: 'Manage products and orders (Local)',
            command: 'node',
            args: ['src/custom-mcp-servers/woocommerce-server.js'],
            env: {
                'WOO_URL': '',
                'WOO_KEY': '',
                'WOO_SECRET': ''
            },
            requiresAuth: true,
            category: 'E-commerce',
            tags: ['WooCommerce', 'Store', 'Products', 'Orders', 'Local'],
            icon: '🛒',
            features: [
                'View products',
                'Update inventory',
                'Manage orders',
                'Store analytics'
            ]
        }
    ]
};
