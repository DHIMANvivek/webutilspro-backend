const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
const { StdioClientTransport } = require('@modelcontextprotocol/sdk/client/stdio.js');
const { spawn } = require('child_process');

/**
 * MCP Service
 * Handles dynamic MCP server connections and operations
 */
class MCPService {
    constructor() {
        // Map to store active MCP clients by session ID
        this.activeClients = new Map();
    }

    /**
     * Connect to an MCP server with custom configuration
     */
    async connect(sessionId, config) {
        try {
            console.log('[MCP] Connecting to MCP server for session:', sessionId);
            console.log('[MCP] Config:', JSON.stringify(config, null, 2));

            // Disconnect any existing connection for this session
            if (this.activeClients.has(sessionId)) {
                console.log('[MCP] Disconnecting existing client for session');
                await this.disconnect(sessionId);
            }

            let { command, args = [], env = {} } = config;

            // Smart command aliasing for VPS (python -> python3)
            if (command === 'python' && process.platform !== 'win32') {
                console.log('[MCP] Aliasing "python" to "python3" for non-Windows environment');
                command = 'python3';
            }

            if (!command) {
                throw new Error('Command is required');
            }

            // Merge environment variables with process env
            const processEnv = {
                ...process.env,
                ...env
            };

            console.log('[MCP] Spawning process:', command, args);

            // Create transport using spawn
            const transport = new StdioClientTransport({
                command,
                args,
                env: processEnv
            });

            // Create MCP client
            const client = new Client({
                name: 'webutilspro-mcp-tester',
                version: '1.0.0'
            }, {
                capabilities: {}
            });

            // Connect to the server
            try {
                await client.connect(transport);
            } catch (connError) {
                if (connError.message.includes('ENOENT') && command === 'python3') {
                    console.warn('[MCP] python3 also failed, trying python just in case');
                    // This is tricky with the SDK, but we can throw a better error
                    throw new Error(`Command "${command}" not found. Try installing python3 or using the provided Node.js tools.`);
                }
                throw connError;
            }

            console.log('[MCP] ✅ Successfully connected to MCP server');

            // Store client and metadata
            this.activeClients.set(sessionId, {
                client,
                transport,
                config,
                connectedAt: new Date()
            });

            // Get server info
            const serverInfo = await this.getServerInfo(sessionId);

            return {
                success: true,
                serverInfo,
                message: 'Successfully connected to MCP server'
            };
        } catch (error) {
            console.error('[MCP] ❌ Connection failed:', error);
            // Clean up any partial connection
            await this.disconnect(sessionId);
            throw new Error(`Failed to connect to MCP server: ${error.message}`);
        }
    }

    /**
     * Disconnect from MCP server
     */
    async disconnect(sessionId) {
        try {
            const clientData = this.activeClients.get(sessionId);
            if (!clientData) {
                return { success: true, message: 'No active connection' };
            }

            console.log('[MCP] Disconnecting session:', sessionId);

            // Close the client connection
            try {
                await clientData.client.close();
            } catch (error) {
                console.error('[MCP] Error closing client:', error.message);
            }

            // Remove from active clients
            this.activeClients.delete(sessionId);

            console.log('[MCP] ✅ Disconnected successfully');
            return { success: true, message: 'Disconnected from MCP server' };
        } catch (error) {
            console.error('[MCP] ❌ Disconnect error:', error);
            // Still remove from active clients even if there's an error
            this.activeClients.delete(sessionId);
            throw error;
        }
    }

    /**
     * Get the active client for a session
     */
    getClient(sessionId) {
        console.log('[MCP] Getting client for session:', sessionId);
        console.log('[MCP] Active sessions:', Array.from(this.activeClients.keys()));
        console.log('[MCP] Total active clients:', this.activeClients.size);

        const clientData = this.activeClients.get(sessionId);
        if (!clientData) {
            throw new Error('No active MCP connection. Please connect first.');
        }
        return clientData.client;
    }

    /**
     * Check if session has an active connection
     */
    isConnected(sessionId) {
        return this.activeClients.has(sessionId);
    }

    /**
     * Get server information
     */
    async getServerInfo(sessionId) {
        const client = this.getClient(sessionId);
        // Server info is available after connection
        return {
            name: client.serverCapabilities?.name || 'Unknown',
            version: client.serverCapabilities?.version || 'Unknown',
            capabilities: client.serverCapabilities || {}
        };
    }

    /**
     * List available tools
     */
    async listTools(sessionId) {
        try {
            const client = this.getClient(sessionId);
            console.log('[MCP] Listing tools for session:', sessionId);

            const response = await client.listTools();
            console.log('[MCP] ✅ Found', response.tools?.length || 0, 'tools');

            return response.tools || [];
        } catch (error) {
            console.error('[MCP] ❌ Error listing tools:', error);
            throw new Error(`Failed to list tools: ${error.message}`);
        }
    }

    /**
     * List available resources
     */
    async listResources(sessionId) {
        try {
            const client = this.getClient(sessionId);
            console.log('[MCP] Listing resources for session:', sessionId);

            const response = await client.listResources();
            console.log('[MCP] ✅ Found', response.resources?.length || 0, 'resources');

            return response.resources || [];
        } catch (error) {
            // If method not found, it means the server doesn't support resources
            if (error.code === -32601 || error.message.includes('Method not found')) {
                console.log('[MCP] Resources not supported by server, returning empty list');
                return [];
            }
            console.error('[MCP] ❌ Error listing resources:', error);
            throw new Error(`Failed to list resources: ${error.message}`);
        }
    }

    /**
     * List available prompts
     */
    async listPrompts(sessionId) {
        try {
            const client = this.getClient(sessionId);
            console.log('[MCP] Listing prompts for session:', sessionId);

            const response = await client.listPrompts();
            console.log('[MCP] ✅ Found', response.prompts?.length || 0, 'prompts');

            return response.prompts || [];
        } catch (error) {
            // If method not found, it means the server doesn't support prompts
            if (error.code === -32601 || error.message.includes('Method not found')) {
                console.log('[MCP] Prompts not supported by server, returning empty list');
                return [];
            }
            console.error('[MCP] ❌ Error listing prompts:', error);
            throw new Error(`Failed to list prompts: ${error.message}`);
        }
    }

    /**
     * Execute a tool
     */
    async executeTool(sessionId, toolName, toolArguments = {}) {
        try {
            const client = this.getClient(sessionId);
            console.log('[MCP] Executing tool:', toolName);
            console.log('[MCP] Arguments:', JSON.stringify(toolArguments, null, 2));

            const response = await client.callTool({
                name: toolName,
                arguments: toolArguments
            });

            console.log('[MCP] ✅ Tool executed successfully');
            return response;
        } catch (error) {
            console.error('[MCP] ❌ Error executing tool:', error);
            throw new Error(`Failed to execute tool: ${error.message}`);
        }
    }

    /**
     * Read a resource
     */
    async readResource(sessionId, uri) {
        try {
            const client = this.getClient(sessionId);
            console.log('[MCP] Reading resource:', uri);

            const response = await client.readResource({ uri });

            console.log('[MCP] ✅ Resource read successfully');
            return response;
        } catch (error) {
            console.error('[MCP] ❌ Error reading resource:', error);
            throw new Error(`Failed to read resource: ${error.message}`);
        }
    }

    /**
     * Execute a prompt
     */
    async executePrompt(sessionId, promptName, promptArguments = {}) {
        try {
            const client = this.getClient(sessionId);
            console.log('[MCP] Executing prompt:', promptName);
            console.log('[MCP] Arguments:', JSON.stringify(promptArguments, null, 2));

            const response = await client.getPrompt({
                name: promptName,
                arguments: promptArguments
            });

            console.log('[MCP] ✅ Prompt executed successfully');
            return response;
        } catch (error) {
            console.error('[MCP] ❌ Error executing prompt:', error);
            throw new Error(`Failed to execute prompt: ${error.message}`);
        }
    }

    /**
     * Cleanup disconnected sessions
     */
    async cleanupStaleSessions(maxAgeMinutes = 30) {
        const now = new Date();
        const sessionsToRemove = [];

        for (const [sessionId, clientData] of this.activeClients.entries()) {
            const ageMinutes = (now - clientData.connectedAt) / 1000 / 60;
            if (ageMinutes > maxAgeMinutes) {
                sessionsToRemove.push(sessionId);
            }
        }

        for (const sessionId of sessionsToRemove) {
            console.log('[MCP] Cleaning up stale session:', sessionId);
            await this.disconnect(sessionId);
        }

        if (sessionsToRemove.length > 0) {
            console.log('[MCP] Cleaned up', sessionsToRemove.length, 'stale sessions');
        }
    }
}

module.exports = new MCPService();
