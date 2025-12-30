/**
 * Default MCP Server Presets
 * These servers require no API keys or environment variables
 */

module.exports = {
    presets: [
        {
            id: 'filesystem-server',
            name: 'Filesystem Server',
            description: 'Browse, read, and search files on your system',
            command: 'npx',
            args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'],
            env: {},
            requiresAuth: false,
            category: 'files',
            tags: ['files', 'filesystem', 'read', 'free', 'no-setup'],
            icon: '📁',
            features: [
                'Read files',
                'List directories',
                'Search files',
                'Safe file access',
                'Configurable root path'
            ],
            note: 'Default path: /tmp - you can change this to any directory'
        },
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
        }
    ]
};
