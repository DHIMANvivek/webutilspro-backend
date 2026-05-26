const mcpService = require('../services/mcp.service');
// Using transformer-based AI for intelligent tool selection
const aiService = require('../services/transformer-ai.service');

function resolveMcpSessionKey(req) {
    const explicitSessionId = req.get('x-mcp-session-id')
        || req.body?.sessionId
        || req.query?.sessionId;

    if (explicitSessionId) {
        return explicitSessionId;
    }

    if (req.headers.cookie || req.session?.mcpSessionId) {
        return req.session?.mcpSessionId || req.sessionID;
    }

    const origin = req.headers.origin || 'no-origin';
    const forwardedFor = req.headers['x-forwarded-for'] || req.ip || 'no-ip';
    const userAgent = req.headers['user-agent'] || 'no-ua';

    return `${origin}|${forwardedFor}|${userAgent}`;
}

/**
 * MCP Controller
 * Handles MCP-related HTTP requests
 */

/**
 * Connect to MCP server
 */
exports.connect = async (req, res) => {
    try {
        const { command, args, env } = req.body;

        if (!command) {
            return res.status(400).json({
                success: false,
                message: 'Command is required'
            });
        }

        const sessionId = resolveMcpSessionKey(req);

        console.log('[MCP Controller] Connect - Session ID:', sessionId);
        console.log('[MCP Controller] Request Origin:', req.headers.origin);
        console.log('[MCP Controller] Request Cookies:', req.headers.cookie ? 'Present' : 'Missing');
        if (req.headers.cookie) console.log('[MCP Controller] Cookie Value:', req.headers.cookie);
        console.log('[MCP Controller] Protocol:', req.protocol);
        console.log('[MCP Controller] Secure:', req.secure);
        console.log('[MCP Controller] X-Forwarded-Proto:', req.headers['x-forwarded-proto']);
        console.log('[MCP Controller] Session data before:', req.session);

        const result = await mcpService.connect(sessionId, {
            command,
            args: args || [],
            env: env || {}
        });

        // Store session marker to trigger Set-Cookie (required when saveUninitialized: false)
        req.session.mcpConnected = true;
        req.session.mcpSessionId = sessionId;
        req.session.lastActivity = new Date().toISOString();

        // Explicitly save session to ensure it persists before responding
        await new Promise((resolve) => {
            req.session.save((err) => {
                if (err) {
                    console.error('[MCP Controller] Error saving session:', err);
                } else {
                    console.log('[MCP Controller] Session saved successfully');
                }
                resolve();
            });
        });

        res.set('X-MCP-Session-Id', sessionId);
        res.json({
            ...result,
            sessionId
        });
    } catch (error) {
        console.error('[MCP Controller] Connect error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to connect to MCP server'
        });
    }
};

/**
 * Disconnect from MCP server
 */
exports.disconnect = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        const result = await mcpService.disconnect(sessionId);

        res.json(result);
    } catch (error) {
        console.error('[MCP Controller] Disconnect error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to disconnect'
        });
    }
};

/**
 * Get connection status
 */
exports.status = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        const isConnected = mcpService.isConnected(sessionId);

        if (isConnected) {
            const serverInfo = await mcpService.getServerInfo(sessionId);
            res.json({
                connected: true,
                serverInfo
            });
        } else {
            res.json({
                connected: false
            });
        }
    } catch (error) {
        console.error('[MCP Controller] Status error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * List available tools
 */
exports.listTools = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        console.log('[MCP Controller] List tools - Session ID:', sessionId);
        const tools = await mcpService.listTools(sessionId);

        res.json({
            success: true,
            tools
        });
    } catch (error) {
        console.error('[MCP Controller] List tools error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * List available resources
 */
exports.listResources = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        console.log('[MCP Controller] List resources - Session ID:', sessionId);
        const resources = await mcpService.listResources(sessionId);

        res.json({
            success: true,
            resources
        });
    } catch (error) {
        console.error('[MCP Controller] List resources error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * List available prompts
 */
exports.listPrompts = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        console.log('[MCP Controller] List prompts - Session ID:', sessionId);
        const prompts = await mcpService.listPrompts(sessionId);

        res.json({
            success: true,
            prompts
        });
    } catch (error) {
        console.error('[MCP Controller] List prompts error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * Get all capabilities (tools, resources, prompts) in one call
 * This helps avoid session race conditions from multiple parallel requests
 */
exports.getCapabilities = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        console.log('[MCP Controller] Get capabilities - Session ID:', sessionId);
        console.log('[MCP Controller] Request Origin:', req.headers.origin);
        console.log('[MCP Controller] Request Cookies:', req.headers.cookie ? 'Present' : 'Missing');
        if (req.headers.cookie) console.log('[MCP Controller] Cookie Value:', req.headers.cookie);

        // Execute all discovery calls
        const [tools, resources, prompts] = await Promise.all([
            mcpService.listTools(sessionId).catch(e => {
                console.warn('[MCP Controller] Tools warning:', e.message);
                return [];
            }),
            mcpService.listResources(sessionId).catch(e => {
                console.warn('[MCP Controller] Resources warning:', e.message);
                return [];
            }),
            mcpService.listPrompts(sessionId).catch(e => {
                console.warn('[MCP Controller] Prompts warning:', e.message);
                return [];
            })
        ]);

        res.json({
            success: true,
            tools,
            resources,
            prompts
        });
    } catch (error) {
        console.error('[MCP Controller] Get capabilities error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * Execute a tool directly
 */
exports.executeTool = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        const { toolName, arguments: toolArguments } = req.body;

        if (!toolName) {
            return res.status(400).json({
                success: false,
                message: 'Tool name is required'
            });
        }

        const result = await mcpService.executeTool(
            sessionId,
            toolName,
            toolArguments || {}
        );

        res.json({
            success: true,
            result
        });
    } catch (error) {
        console.error('[MCP Controller] Execute tool error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * Read a resource
 */
exports.readResource = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        const { uri } = req.body;

        if (!uri) {
            return res.status(400).json({
                success: false,
                message: 'Resource URI is required'
            });
        }

        const result = await mcpService.readResource(sessionId, uri);

        res.json({
            success: true,
            result
        });
    } catch (error) {
        console.error('[MCP Controller] Read resource error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * Execute a prompt
 */
exports.executePrompt = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        const { promptName, arguments: promptArguments } = req.body;

        if (!promptName) {
            return res.status(400).json({
                success: false,
                message: 'Prompt name is required'
            });
        }

        const result = await mcpService.executePrompt(
            sessionId,
            promptName,
            promptArguments || {}
        );

        res.json({
            success: true,
            result
        });
    } catch (error) {
        console.error('[MCP Controller] Execute prompt error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * Chat interface with AI interpretation
 */
exports.chat = async (req, res) => {
    try {
        const sessionId = resolveMcpSessionKey(req);
        const { message, history = [] } = req.body;

        if (!message) {
            return res.status(400).json({
                success: false,
                message: 'Message is required'
            });
        }

        // Get available tools
        const tools = await mcpService.listTools(sessionId);

        // Use AI to interpret user intent and match to tools
        const interpretation = await aiService.interpretMCPCommand(
            message,
            tools,
            history
        );

        let responseMessage = '';
        let responseData = null;

        // If AI identified a tool to execute
        if (interpretation.toolName) {
            try {
                const result = await mcpService.executeTool(
                    sessionId,
                    interpretation.toolName,
                    interpretation.arguments
                );

                responseMessage = `✅ Executed "${interpretation.toolName}":\n\n${JSON.stringify(result, null, 2)}`;
                responseData = result;
            } catch (error) {
                responseMessage = `❌ Error executing "${interpretation.toolName}": ${error.message}`;
            }
        } else {
            responseMessage = interpretation.response || 'I\'m not sure how to help with that. Try asking about available tools or executing a specific tool.';
        }

        res.json({
            success: true,
            message: responseMessage,
            data: responseData,
            intent: interpretation.intent,
            toolName: interpretation.toolName,
            arguments: interpretation.arguments
        });
    } catch (error) {
        console.error('[MCP Controller] Chat error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

/**
 * Get preset MCP server configurations
 * These are default servers that require no environment variables
 */
exports.getPresets = (req, res) => {
    try {
        const defaultServers = require('../config/default-mcp-servers');

        res.json({
            success: true,
            presets: defaultServers.presets
        });
    } catch (error) {
        console.error('[MCP Controller] Get presets error:', error);
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

