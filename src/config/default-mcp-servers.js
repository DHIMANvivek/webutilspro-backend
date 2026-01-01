/**
 * Default MCP Server Presets
 * These servers require no API keys or environment variables
 */

module.exports = {
    presets: [
        {
            id: 'time-server',
            name: 'Public Time Server',
            description: 'Standardized global time and timezone tool',
            command: 'npx',
            args: ['-y', '@mcpcentral/mcp-time'],
            env: {},
            requiresAuth: false,
            category: 'utility',
            tags: ['time', 'global', 'mcpcentral', 'standard'],
            icon: '🌍',
            features: [
                'Global timezones',
                'Precise UTC matching',
                'Cross-platform support'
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
        }
    ]
};
