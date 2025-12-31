#!/usr/bin/env node
const { Server } = require('@modelcontextprotocol/sdk/server/index.js');
const { StdioServerTransport } = require('@modelcontextprotocol/sdk/server/stdio.js');
const { CallToolRequestSchema, ListToolsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');

/**
 * Custom Time MCP Server
 * Provides current time and timezone information, with focus on UTC and IST.
 */
class TimeServer {
    constructor() {
        this.server = new Server(
            {
                name: 'internal-time-server',
                version: '1.1.0', // Version bump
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
                                    description: 'IANA timezone identifier (e.g., "Asia/Kolkata" for IST, "UTC", "America/New_York")',
                                },
                            },
                        },
                    },
                    {
                        name: 'get_ist_time',
                        description: 'Get the current time in Indian Standard Time (IST)',
                        inputSchema: { type: 'object', properties: {} },
                    },
                    {
                        name: 'get_time_summary',
                        description: 'Get a summary showing both UTC and IST current times',
                        inputSchema: { type: 'object', properties: {} },
                    }
                ],
            };
        });

        // Call Tool
        this.server.setRequestHandler(CallToolRequestSchema, async (request) => {
            const { name, arguments: args } = request.params;

            const formatTime = (tz) => {
                const now = new Date();
                return {
                    timezone: tz,
                    formatted: now.toLocaleString('en-IN', {
                        timeZone: tz,
                        dateStyle: 'full',
                        timeStyle: 'medium'
                    }),
                    iso: now.toISOString(),
                    timestamp: now.getTime()
                };
            };

            try {
                if (name === 'get_current_time') {
                    const timezone = args?.timezone || 'UTC';
                    const data = formatTime(timezone);
                    return { content: [{ type: 'text', text: `Current time in ${timezone}:\n${data.formatted}` }] };
                }

                if (name === 'get_ist_time') {
                    const data = formatTime('Asia/Kolkata');
                    return { content: [{ type: 'text', text: `🇮🇳 IST (Indian Standard Time):\n${data.formatted}` }] };
                }

                if (name === 'get_time_summary') {
                    const utc = formatTime('UTC');
                    const ist = formatTime('Asia/Kolkata');
                    const text = `🕒 **Time Summary**\n\n🌐 **UTC:** ${utc.formatted}\n🇮🇳 **IST:** ${ist.formatted}`;
                    return { content: [{ type: 'text', text }] };
                }

                throw new Error(`Unknown tool: ${name}`);
            } catch (error) {
                return {
                    content: [{ type: 'text', text: `Error: ${error.message}` }],
                    isError: true,
                };
            }
        });
    }

    async run() {
        const transport = new StdioServerTransport();
        await this.server.connect(transport);
        console.error('Time Server running on stdio');
    }
}

new TimeServer();
