/**
 * Transformer-based AI Service
 * Uses HuggingFace transformers for intelligent tool selection
 */
class TransformerAIService {
    constructor() {
        this.classifier = null;
        this.embedder = null;
        this.isInitialized = false;
    }

    /**
     * Initialize the transformer models
     * Uses small, efficient models that run locally
     */
    async initialize() {
        if (this.isInitialized) {
            return;
        }

        try {
            console.log('[Transformer AI] Initializing models...');

            // Dynamically import the ES module
            const { pipeline } = await import('@xenova/transformers');

            // Zero-shot classifier for intent classification
            // This model can classify text into ANY categories without training
            this.classifier = await pipeline(
                'zero-shot-classification',
                'Xenova/distilbert-base-uncased-mnli'
            );

            // Sentence embeddings for semantic similarity
            this.embedder = await pipeline(
                'feature-extraction',
                'Xenova/all-MiniLM-L6-v2'
            );

            this.isInitialized = true;
            console.log('✅ [Transformer AI] Models loaded successfully!');
        } catch (error) {
            console.error('[Transformer AI] Initialization error:', error);
            throw error;
        }
    }

    /**
     * Calculate cosine similarity between two vectors
     */
    cosineSimilarity(vecA, vecB) {
        const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
        const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
        const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
        return dotProduct / (magnitudeA * magnitudeB);
    }

    /**
     * Get embedding vector for text
     */
    async getEmbedding(text) {
        const output = await this.embedder(text, {
            pooling: 'mean',
            normalize: true,
            truncation: true
        });
        return Array.from(output.data);
    }

    /**
     * Interpret MCP command using transformer models
     */
    async interpretMCPCommand(message, availableTools = [], history = []) {
        try {
            await this.initialize();

            console.log('[Transformer AI] Interpreting:', message);
            console.log('[Transformer AI] Available tools:', availableTools.map(t => t.name).join(', '));

            const lowerMessage = message.toLowerCase().trim();

            // Check if user wants to list tools
            if (/(list|show|what|which|available).*(tools?|commands?|functions?)/i.test(message)) {
                return {
                    intent: 'list_tools',
                    response: `Available tools:\n\n${availableTools.map(t => `• ${t.name}: ${t.description || 'No description'}`).join('\n')}`,
                    toolName: null,
                    arguments: {}
                };
            }

            if (availableTools.length === 0) {
                return {
                    intent: 'error',
                    response: 'No tools are available. Please connect to an MCP server first.',
                    toolName: null,
                    arguments: {}
                };
            }

            // 1. Try Heuristic Matching (Fastest & most reliable for common patterns)
            const heuristicMatch = this.matchToolsByHeuristics(message, availableTools);
            if (heuristicMatch) {
                console.log('[Transformer AI] Heuristic match found:', heuristicMatch.name);
                const toolArguments = this.extractToolArguments(message, heuristicMatch);
                return {
                    intent: 'execute_tool',
                    response: `Executing ${heuristicMatch.name}...`,
                    toolName: heuristicMatch.name,
                    arguments: toolArguments
                };
            }

            // Create labels for zero-shot classification
            const toolLabels = availableTools.map(tool => {
                // Combine tool name and description for better matching
                return `${tool.name.replace(/_/g, ' ')} - ${tool.description || ''}`;
            });

            console.log('[Transformer AI] Classifying query against tools...');

            // Use zero-shot classification to find the best tool
            const classificationResult = await this.classifier(message, toolLabels, {
                multi_label: false,
                truncation: true
            });

            console.log('[Transformer AI] Classification scores:',
                classificationResult.labels.map((label, i) =>
                    `${label.split(' - ')[0]}: ${classificationResult.scores[i].toFixed(3)}`
                ).join(', ')
            );

            // DEBUG: Print all details
            console.log('[Transformer AI] Full classification result:', JSON.stringify(classificationResult, null, 2));

            // Get the best matching tool
            const bestScore = classificationResult.scores[0];
            const bestLabelIndex = toolLabels.indexOf(classificationResult.labels[0]);
            const bestTool = availableTools[bestLabelIndex];

            // Set confidence threshold - lowered for short queries
            if (bestScore < 0.25) {
                // Use semantic similarity as fallback
                console.log('[Transformer AI] Low confidence, using semantic similarity...');
                const scoredTools = await this.scoreToolsBySimilarity(message, availableTools);

                if (scoredTools[0].score < 0.25) {
                    return {
                        intent: 'unknown',
                        response: `I'm not sure which tool to use for: "${message}"\n\nAvailable tools:\n${availableTools.map(t => `• ${t.name}: ${t.description || 'No description'}`).join('\n')}\n\nTry being more specific or mention the tool name directly.`,
                        toolName: null,
                        arguments: {}
                    };
                }

                const matchedTool = scoredTools[0].tool;
                const toolArguments = this.extractToolArguments(message, matchedTool);

                return {
                    intent: 'execute_tool',
                    response: `Executing ${matchedTool.name}...`,
                    toolName: matchedTool.name,
                    arguments: toolArguments
                };
            }

            console.log('[Transformer AI] Selected tool:', bestTool.name, 'with confidence:', bestScore.toFixed(3));

            // Extract arguments for the selected tool
            const toolArguments = this.extractToolArguments(message, bestTool);

            return {
                intent: 'execute_tool',
                response: `Executing ${bestTool.name}...`,
                toolName: bestTool.name,
                arguments: toolArguments
            };

        } catch (error) {
            console.error('[Transformer AI] Error:', error);
            return {
                intent: 'error',
                response: `Error interpreting command: ${error.message}`,
                toolName: null,
                arguments: {}
            };
        }
    }

    /**
     * Score tools using semantic similarity (fallback method)
     */
    async scoreToolsBySimilarity(message, availableTools) {
        const messageEmbedding = await this.getEmbedding(message);

        const scoredTools = await Promise.all(
            availableTools.map(async (tool) => {
                const toolText = `${tool.name.replace(/_/g, ' ')} ${tool.description || ''}`;
                const toolEmbedding = await this.getEmbedding(toolText);
                const similarity = this.cosineSimilarity(messageEmbedding, toolEmbedding);

                return { tool, score: similarity };
            })
        );

        // Sort by score (highest first)
        scoredTools.sort((a, b) => b.score - a.score);

        console.log('[Transformer AI] Similarity scores:',
            scoredTools.map(st => `${st.tool.name}: ${st.score.toFixed(3)}`).join(', ')
        );

        // DEBUG: Print full scored tools
        console.log('[Transformer AI] Full ranked candidates:', JSON.stringify(scoredTools.map(t => ({ name: t.tool.name, score: t.score })), null, 2));

        return scoredTools;
    }

    /**
     * Match tools using regex heuristics (Rule-based fallback)
     */
    matchToolsByHeuristics(message, availableTools) {
        const lowerMsg = message.toLowerCase().trim();

        // Search/Query Logic
        const isSearchQuery = /^(search|find|look up|what|who|where|when|how|why|is there|are there|weather|news|price|stock)/i.test(lowerMsg);
        if (isSearchQuery) {
            // Find a tool that looks like a search tool
            const searchTool = availableTools.find(t =>
                t.name.includes('search') ||
                t.name.includes('google') ||
                t.name.includes('bing') ||
                t.name.includes('ddg') ||
                (t.description && t.description.toLowerCase().includes('web search'))
            );
            if (searchTool) return searchTool;
        }

        // Calculation Logic
        const isCalculation = /^(calculate|compute|solve|math|add|subtract|multiply|divide|\d+\s*[\+\-\*\/])/.test(lowerMsg);
        if (isCalculation) {
            const mathTool = availableTools.find(t =>
                t.name.includes('math') ||
                t.name.includes('calc') ||
                t.name.includes('compute') ||
                t.name.includes('sequential') // sequentialthinking often handles logic
            );
            if (mathTool) return mathTool;
        }

        return null;
    }

    /**
     * Extract arguments for a tool based on its schema
     */
    extractToolArguments(message, tool) {
        const toolArguments = {};
        const schema = tool.inputSchema || {};
        const properties = schema.properties || {};
        const requiredArgs = schema.required || [];

        console.log('[Transformer AI] Extracting arguments for tool:', tool.name);

        // Find all numbers in the message for unique assignment
        const allNumbers = (message.match(/\d+(\.\d+)?/g) || []).map(n => ({ val: n, used: false }));
        const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        // PASS 1: Keyword-based matching (Highest priority)
        for (const [argName, argSchema] of Object.entries(properties)) {
            const argType = argSchema.type;
            const argDesc = (argSchema.description || '').toLowerCase();
            const escapedName = escapeRegex(argName);

            // Numeric keyword match
            if (argType === 'number' || argType === 'integer') {
                const fieldKeywords = [argName, ...argDesc.split(/\s+/)].filter(k => k.length > 3);
                for (const kw of fieldKeywords) {
                    const escapedKw = escapeRegex(kw);
                    const regex = new RegExp(`(?:${escapedKw}|${escapedName})\\s*(?:is|:|=)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
                    const match = message.match(regex);
                    if (match) {
                        const matchedVal = match[1];
                        toolArguments[argName] = argType === 'integer' ? parseInt(matchedVal) : parseFloat(matchedVal);
                        const numObj = allNumbers.find(n => n.val === matchedVal && !n.used);
                        if (numObj) numObj.used = true;
                        break;
                    }
                }
            }
            // Boolean keyword match
            else if (argType === 'boolean') {
                const fieldKeywords = [argName, ...argDesc.split(/\s+/)].filter(k => k.length > 3);
                for (const kw of fieldKeywords) {
                    const escapedKw = escapeRegex(kw);
                    const regex = new RegExp(`(?:${escapedKw}|${escapedName})\\s*(?:is|:|=)?\\s*(true|false|yes|no|on|off|enable|disable)`, 'i');
                    const match = message.match(regex);
                    if (match) {
                        toolArguments[argName] = /(true|yes|on|enable)/i.test(match[1]);
                        break;
                    }
                }
            }
        }

        // PASS 2: Fallbacks and Positional assignment
        let numberIdx = 0;
        for (const [argName, argSchema] of Object.entries(properties)) {
            if (toolArguments[argName] !== undefined) continue;

            const argType = argSchema.type;
            const escapedName = escapeRegex(argName);

            // Numeric fallback
            if (argType === 'number' || argType === 'integer') {
                const availableNum = allNumbers.find((n, i) => i >= numberIdx && !n.used);
                if (availableNum) {
                    toolArguments[argName] = argType === 'integer' ? parseInt(availableNum.val) : parseFloat(availableNum.val);
                    availableNum.used = true;
                    if (allNumbers[numberIdx] === availableNum) numberIdx++;
                } else if (argName === 'count' && !toolArguments[argName]) {
                    // Override default count to avoid rate limits - user requested 1
                    toolArguments[argName] = 1;
                } else if (argSchema.default !== undefined) {
                    toolArguments[argName] = argSchema.default;
                } else if (requiredArgs.includes(argName)) {
                    toolArguments[argName] = 1;
                }
            }
            // Boolean fallback
            else if (argType === 'boolean') {
                if (/(yes|true|enable|on)/i.test(message)) {
                    toolArguments[argName] = true;
                } else if (/(no|false|disable|off)/i.test(message)) {
                    toolArguments[argName] = false;
                } else if (argSchema.default !== undefined) {
                    toolArguments[argName] = argSchema.default;
                } else if (requiredArgs.includes(argName)) {
                    toolArguments[argName] = false;
                }
            }
            // String fallback
            else if (argType === 'string' || !argType) {
                if (argName === 'query' || argName.includes('query') || argName.includes('search')) {
                    let query = message.replace(/^(search for|find|look up|what is|who is|where is|when is|how|why|get|show|how many|is there|are there|calculate|solve|think about|tell me)\s+/i, '');
                    query = query.replace(/^the\s+/i, '');
                    toolArguments[argName] = query.trim();
                } else if (argName.includes('path') || argName.includes('file') || argName.includes('uri')) {
                    let pathMatch = message.match(/["']([^"']+)["']/);
                    if (!pathMatch) pathMatch = message.match(/([\/\\][\w\/.\\-]+)/);
                    if (!pathMatch) pathMatch = message.match(/\s([^\s]+)$/);
                    if (pathMatch) toolArguments[argName] = pathMatch[1];
                } else if (argName.includes('content') || argName.includes('text') || argName.includes('thought') || argName.includes('data')) {
                    const contentMatch = message.match(new RegExp(`(?:${escapedName}|text|content|thought)\\s*(?:is|:|=)?\\s*["']([^"']+)["']`, 'i'));
                    if (contentMatch) {
                        toolArguments[argName] = contentMatch[1];
                    } else if (requiredArgs.includes(argName)) {
                        let fallback = message.replace(/^(search for|find|look up|what is|who is|where is|when is|how|why|get|show|how many|is there|are there|calculate|solve|think about|tell me)\s+/i, '');
                        toolArguments[argName] = fallback.trim();
                    }
                } else if (requiredArgs.includes(argName)) {
                    toolArguments[argName] = message.trim();
                } else if (argSchema.default !== undefined) {
                    toolArguments[argName] = argSchema.default;
                }
            }
        }

        console.log('[Transformer AI] Extracted arguments:', toolArguments);
        return toolArguments;
    }
}

module.exports = new TransformerAIService();
