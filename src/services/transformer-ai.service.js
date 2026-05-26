/**
 * Transformer-based AI Service
 * Optimized with LAZY LOADING to keep memory usage low on VPS
 */
const fs = require('fs');
const path = require('path');

class TransformerAIService {
    constructor() {
        this.classifier = null;
        this.embedder = null;
        this.generator = null;
        this.isInitializedBase = false;
    }

    /**
     * Basic initialization for the library environment
     */
    async ensureBaseInitialized() {
        if (this.isInitializedBase) return;
        const { env } = await import('@xenova/transformers');
        if (process.env.HUGGINGFACE_API_KEY) {
            env.token = process.env.HUGGINGFACE_API_KEY;
        }
        env.allowLocalModels = true;
        env.useBrowserCache = false;
        env.cacheDir = process.env.TRANSFORMERS_CACHE_DIR
            || path.join('/tmp', 'webutilspro-transformers-cache');

        try {
            fs.mkdirSync(env.cacheDir, { recursive: true });
        } catch (error) {
            console.warn('[Transformer AI] Unable to pre-create cache directory:', error.message);
        }
        this.isInitializedBase = true;
    }

    async getClassifier() {
        if (this.classifier) return this.classifier;
        await this.ensureBaseInitialized();
        console.log('🧠 [Transformer AI] Lazy-loading Classifier...');
        const { pipeline } = await import('@xenova/transformers');
        this.classifier = await pipeline('zero-shot-classification', 'Xenova/distilbert-base-uncased-mnli');
        return this.classifier;
    }

    async getEmbedder() {
        if (this.embedder) return this.embedder;
        await this.ensureBaseInitialized();
        console.log('🧠 [Transformer AI] Lazy-loading Embedder...');
        const { pipeline } = await import('@xenova/transformers');
        this.embedder = await pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2');
        return this.embedder;
    }

    async getGenerator() {
        if (this.generator) return this.generator;
        await this.ensureBaseInitialized();
        console.log('🧠 [Transformer AI] Lazy-loading Generator...');
        const { pipeline } = await import('@xenova/transformers');
        this.generator = await pipeline('text2text-generation', 'Xenova/LaMini-Flan-T5-77M');
        return this.generator;
    }

    cosineSimilarity(vecA, vecB) {
        const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
        const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
        const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
        return dotProduct / (magnitudeA * magnitudeB);
    }

    async getEmbedding(text) {
        const embedder = await this.getEmbedder();
        const output = await embedder(text, { pooling: 'mean', normalize: true, truncation: true });
        return Array.from(output.data);
    }

    /**
     * Interpret MCP command using transformer models
     */
    async interpretMCPCommand(message, availableTools = [], history = []) {
        try {
            console.log('[Transformer AI] Interpreting:', message);
            const lowerMessage = message.toLowerCase().trim();

            if (/(list|show|what|which|available).*(tools?|commands?|functions?)/i.test(message)) {
                return {
                    intent: 'list_tools',
                    response: `Available tools:\n\n${availableTools.map(t => `• ${t.name}: ${t.description || 'No description'}`).join('\n')}`,
                    toolName: null,
                    arguments: {}
                };
            }

            if (availableTools.length === 0) {
                return { intent: 'error', response: 'No tools available.', toolName: null, arguments: {} };
            }

            const heuristicMatch = this.matchToolsByHeuristics(message, availableTools);
            if (heuristicMatch) {
                return {
                    intent: 'execute_tool',
                    response: `Executing ${heuristicMatch.name}...`,
                    toolName: heuristicMatch.name,
                    arguments: this.extractToolArguments(message, heuristicMatch)
                };
            }

            const classifier = await this.getClassifier();
            const toolLabels = availableTools.map(tool => `${tool.name.replace(/_/g, ' ')} - ${tool.description || ''}`);
            const classificationResult = await classifier(message, toolLabels, { multi_label: false, truncation: true });

            const bestScore = classificationResult.scores[0];
            const bestTool = availableTools[toolLabels.indexOf(classificationResult.labels[0])];

            if (bestScore < 0.25) {
                const scoredTools = await this.scoreToolsBySimilarity(message, availableTools);
                if (scoredTools[0].score < 0.25) {
                    return { intent: 'unknown', response: "Confidence too low.", toolName: null, arguments: {} };
                }
                const matchedTool = scoredTools[0].tool;
                return {
                    intent: 'execute_tool',
                    response: `Executing ${matchedTool.name}...`,
                    toolName: matchedTool.name,
                    arguments: this.extractToolArguments(message, matchedTool)
                };
            }

            return {
                intent: 'execute_tool',
                response: `Executing ${bestTool.name}...`,
                toolName: bestTool.name,
                arguments: this.extractToolArguments(message, bestTool)
            };
        } catch (error) {
            console.error('[Transformer AI] Error:', error);
            return { intent: 'error', response: `Error: ${error.message}`, toolName: null, arguments: {} };
        }
    }

    async scoreToolsBySimilarity(message, availableTools) {
        const messageEmbedding = await this.getEmbedding(message);
        const scoredTools = await Promise.all(availableTools.map(async (tool) => {
            const toolText = `${tool.name.replace(/_/g, ' ')} ${tool.description || ''}`;
            const toolEmbedding = await this.getEmbedding(toolText);
            const similarity = this.cosineSimilarity(messageEmbedding, toolEmbedding);
            return { tool, score: similarity };
        }));
        scoredTools.sort((a, b) => b.score - a.score);
        return scoredTools;
    }

    matchToolsByHeuristics(message, availableTools) {
        const lowerMsg = message.toLowerCase().trim();

        // Time heuristics (Public Server support)
        if (
            lowerMsg === 'current time'
            || lowerMsg === 'time'
            || lowerMsg === 'now'
            || /\b(what(?:'s| is)? the time|tell me the time|what time is it|current time|local time|time now)\b/i.test(lowerMsg)
        ) {
            const tool = availableTools.find(t => t.name === 'current_time');
            if (tool) return tool;
        }

        if (lowerMsg.includes('timestamp') || lowerMsg.includes('unix')) {
            const tool = availableTools.find(t => t.name === 'get_timestamp');
            if (tool) return tool;
        }

        if (lowerMsg.includes('week')) {
            const tool = availableTools.find(t => t.name === 'get_week_year');
            if (tool) return tool;
        }

        if (lowerMsg.includes('convert') || lowerMsg.includes('change')) {
            const tool = availableTools.find(t => t.name === 'convert_time');
            if (tool) return tool;
        }

        if (lowerMsg.includes('ago') || lowerMsg.includes('from now') || lowerMsg.includes('relative')) {
            const tool = availableTools.find(t => t.name === 'relative_time');
            if (tool) return tool;
        }

        if (lowerMsg === 'days' || lowerMsg.includes('days in')) {
            const tool = availableTools.find(t => t.name === 'days_in_month');
            if (tool) return tool;
        }

        // Custom/IST heuristics
        if (lowerMsg.includes('ist') || lowerMsg.includes('india time')) {
            const tool = availableTools.find(t => t.name === 'get_ist_time' || t.name === 'current_time');
            if (tool) return tool;
        }

        if (/^(search|find|look up|where|what|how)/i.test(lowerMsg)) {
            const searchTool = availableTools.find(t => t.name.includes('search') || t.name.includes('google') || t.name.includes('location'));
            if (searchTool) return searchTool;
        }
        return null;
    }

    extractToolArguments(message, tool) {
        const toolArguments = {};
        const schema = tool.inputSchema || {};
        const properties = schema.properties || {};
        const requiredArgs = schema.required || [];
        const lowerMessage = message.toLowerCase().trim();

        const allNumbers = (message.match(/\d+(\.\d+)?/g) || []).map(n => ({ val: n, used: false }));
        const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        for (const [argName, argSchema] of Object.entries(properties)) {
            const argType = argSchema.type;
            const escapedName = escapeRegex(argName);

            // Numeric extraction
            if (argType === 'number' || argType === 'integer') {
                const regex = new RegExp(`(?:${escapedName})\\s*(?:is|:|=)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
                const match = message.match(regex);
                if (match) {
                    toolArguments[argName] = argType === 'integer' ? parseInt(match[1]) : parseFloat(match[1]);
                    const numObj = allNumbers.find(n => n.val === match[1] && !n.used);
                    if (numObj) numObj.used = true;
                }
            }
            // String extraction (Crucial for queries and timezones)
            else if (argType === 'string' || !argType) {
                if (argName === 'timezone' || argName === 'tz') {
                    if (lowerMessage.includes('ist') || lowerMessage.includes('india')) {
                        toolArguments[argName] = 'Asia/Kolkata';
                    } else if (lowerMessage.includes('utc')) {
                        toolArguments[argName] = 'UTC';
                    } else if (lowerMessage === 'current time' || lowerMessage === 'time') {
                        // Default to local/IST for general "time" requests if not specified
                        toolArguments[argName] = 'Asia/Kolkata';
                    } else {
                        // Extract probable city/region names
                        const parts = message.split(/\s+/);
                        const probableTz = parts.find(p => p.length > 3 && !['time', 'what', 'is', 'the', 'get', 'current'].includes(p.toLowerCase()));
                        if (probableTz) toolArguments[argName] = probableTz;
                    }
                }
                else if (argName === 'query' || argName.includes('query') || argName.includes('search') || argName === 'location') {
                    // Logic to extract relevant text after the command
                    let query = message.replace(/^(search for|find|look up|where is|what is|get|show|think about|tell me)\s+/i, '');
                    query = query.replace(/^the\s+/i, '').trim();
                    if (query) toolArguments[argName] = query;
                } else if (requiredArgs.includes(argName) && !toolArguments[argName]) {
                    // Positional fallback for short messages like "ludhiana"
                    toolArguments[argName] = message.trim();
                }
            }
        }
        return toolArguments;
    }

    async explainErrorLocally(code, errorMessage) {
        try {
            const generator = await this.getGenerator();
            const prompt = `Explain why this programming error happens and how to fix it: Code: ${code} Error: ${errorMessage}`;
            console.log('🤖 [Transformer AI] Generating local explanation...');
            const result = await generator(prompt, { max_new_tokens: 200, temperature: 0.7, do_sample: true, repetition_penalty: 1.2, top_p: 0.9, top_k: 40 });
            return result[0].generated_text;
        } catch (error) {
            console.error('[Transformer AI] Local explanation failed:', error);
            return null;
        }
    }

    async optimizePromptLocally(prompt) {
        try {
            const generator = await this.getGenerator();
            const input = `Optimize this AI prompt to be more detailed: "${prompt}"`;
            console.log('🤖 [Transformer AI] Generating local optimization...');
            const result = await generator(input, { max_new_tokens: 250, temperature: 0.7, do_sample: true, repetition_penalty: 1.2, top_p: 0.9, top_k: 40 });
            return result[0].generated_text;
        } catch (error) {
            console.error('[Transformer AI] Local optimization failed:', error);
            return null;
        }
    }
}

module.exports = new TransformerAIService();
