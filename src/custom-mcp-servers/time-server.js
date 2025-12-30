#!/usr/bin/env node
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { CallToolRequestSchema, ListToolsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');

/**
 * Custom Time MCP Server
 * Provides current time and timezone information
 */
class TimeServer {
    constructor() {
        this.server = new Server(
            {
                name: 'internal-time-server',
                version: '1.0.0',
            },
            {
                capabilities: {
                    tools: {},
                },
            }
        );

        this.setupHandlers();
        this.run();
    }

    setupHandlers() {
        // List Tools
        this.server.setRequestHandler(ListToolsRequestSchema, async () => {
            return {
                tools: [
                    {
                        name: 'get_current_time',
                        description: 'Get the current time in a specific timezone',
                        inputSchema: {
                            type: 'object',
                            properties: {
                                timezone: {
                                    type: 'string',
                                    description: 'The IANA timezone identifier (e.g., "America/New_York", "UTC", "Europe/London")',
                                },
                            },
                        },
                    },
                ],
            };
        });

        // Call Tool
        this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
            if (request.params.name === 'get_current_time') {
                const timezone = request.params.arguments?.timezone || 'UTC';
                try {
                    const now = new Date();
                    const timeString = now.toLocaleString('en-US', { timeZone: timezone });
                    const isoString = now.toISOString();

                    return {
                        content: [
                            {
                                type: 'text',
                                text: JSON.stringify({
                                    timezone,
                                    time: timeString,
                                    iso: isoString,
                                    timestamp: now.getTime()
                                }, null, 2),
                            },
                        ],
                    };
                } catch (error) {
                    return {
                        content: [
                            {
                                type: 'text',
                                text: `Error getting time for timezone ${timezone}: ${error.message}`,
                            },
                        ],
                        isError: true,
                    };
                }
            }
            throw new Error(`Unknown tool: ${request.params.name}`);
        });
    }

    async run() {
        const transport = new StdioServerTransport();
        await this.server.connect(transport);
        console.error('Time Server running on stdio');
    }
}

new TimeServer();
