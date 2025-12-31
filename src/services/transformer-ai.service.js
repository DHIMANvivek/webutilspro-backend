/**
 * Transformer-based AI Service
 * Uses HuggingFace transformers for intelligent tool selection and local fallbacks
 */
class TransformerAIService {
    constructor() {
        this.classifier = null;
        this.embedder = null;
        this.generator = null;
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
            const { pipeline, env } = await import('@xenova/transformers');

            // Set token for authenticated access to HF Hub
            if (process.env.HUGGINGFACE_API_KEY) {
                env.token = process.env.HUGGINGFACE_API_KEY;
            }

            // Ensure remote access is allowed for direct hub fetching
            env.allowLocalModels = true;
            env.useBrowserCache = false;

            // Zero-shot classifier for intent classification
            this.classifier = await pipeline(
                'zero-shot-classification',
                'Xenova/distilbert-base-uncased-mnli'
            );

            // Sentence embeddings for semantic similarity
            this.embedder = await pipeline(
                'feature-extraction',
                'Xenova/all-MiniLM-L6-v2'
            );

            // Small generative model for summaries and explanations (Fallback)
            this.generator = await pipeline(
                'text2text-generation',
                'Xenova/LaMini-Flan-T5-77M'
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
                return {
                    intent: 'error',
                    response: 'No tools are available. Please connect to an MCP server first.',
                    toolName: null,
                    arguments: {}
                };
            }

            const heuristicMatch = this.matchToolsByHeuristics(message, availableTools);
            if (heuristicMatch) {
                const toolArguments = this.extractToolArguments(message, heuristicMatch);
                return {
                    intent: 'execute_tool',
                    response: `Executing ${heuristicMatch.name}...`,
                    toolName: heuristicMatch.name,
                    arguments: toolArguments
                };
            }

            const toolLabels = availableTools.map(tool => {
                return `${tool.name.replace(/_/g, ' ')} - ${tool.description || ''}`;
            });

            const classificationResult = await this.classifier(message, toolLabels, {
                multi_label: false,
                truncation: true
            });

            const bestScore = classificationResult.scores[0];
            const bestLabelIndex = toolLabels.indexOf(classificationResult.labels[0]);
            const bestTool = availableTools[bestLabelIndex];

            if (bestScore < 0.25) {
                const scoredTools = await this.scoreToolsBySimilarity(message, availableTools);

                if (scoredTools[0].score < 0.25) {
                    return {
                        intent: 'unknown',
                        response: `I'm not sure which tool to use. Try being more specific.`,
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
     * Score tools by semantic similarity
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

        scoredTools.sort((a, b) => b.score - a.score);
        return scoredTools;
    }

    /**
     * Heuristic tool matching
     */
    matchToolsByHeuristics(message, availableTools) {
        const lowerMsg = message.toLowerCase().trim();
        if (/^(search|find|look up|what|who|where|when|how|why|is there|are there|weather|news|price|stock)/i.test(lowerMsg)) {
            const searchTool = availableTools.find(t =>
                t.name.includes('search') || t.name.includes('google') || t.name.includes('bing')
            );
            if (searchTool) return searchTool;
        }
        return null;
    }

    /**
     * Extract arguments for a tool
     */
    extractToolArguments(message, tool) {
        const toolArguments = {};
        const schema = tool.inputSchema || {};
        const properties = schema.properties || {};
        const requiredArgs = schema.required || [];

        const allNumbers = (message.match(/\d+(\.\d+)?/g) || []).map(n => ({ val: n, used: false }));
        const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        for (const [argName, argSchema] of Object.entries(properties)) {
            const argType = argSchema.type;
            const argDesc = (argSchema.description || '').toLowerCase();
            const escapedName = escapeRegex(argName);

            if (argType === 'number' || argType === 'integer') {
                const regex = new RegExp(`(?:${escapedName})\\s*(?:is|:|=)?\\s*(\\d+(?:\\.\\d+)?)`, 'i');
                const match = message.match(regex);
                if (match) {
                    toolArguments[argName] = argType === 'integer' ? parseInt(match[1]) : parseFloat(match[1]);
                    const numObj = allNumbers.find(n => n.val === match[1] && !n.used);
                    if (numObj) numObj.used = true;
                }
            } else if (argType === 'string' || !argType) {
                if (argName === 'query' || argName.includes('query')) {
                    let query = message.replace(/^(search for|find|look up|what is)\s+/i, '');
                    toolArguments[argName] = query.trim();
                }
            }
        }
        return toolArguments;
    }

    /**
     * Explain a code error locally using a small transformer model
     */
    async explainErrorLocally(code, errorMessage) {
        try {
            await this.initialize();
            const prompt = `Explain why this error happens and how to fix it: Code: ${code} Error: ${errorMessage}`;

            const result = await this.generator(prompt, {
                max_new_tokens: 200,
                temperature: 0.7
            });

            return result[0].generated_text;
        } catch (error) {
            console.error('[Transformer AI] Local explanation failed:', error);
            return null;
        }
    }

    /**
     * Optimize a prompt locally using a small transformer model
     */
    async optimizePromptLocally(prompt) {
        try {
            await this.initialize();
            const input = `Optimize this AI prompt to be more detailed: "${prompt}"`;

            const result = await this.generator(input, {
                max_new_tokens: 250,
                temperature: 0.7
            });

            return result[0].generated_text;
        } catch (error) {
            console.error('[Transformer AI] Local optimization failed:', error);
            return null;
        }
    }
}

module.exports = new TransformerAIService();
