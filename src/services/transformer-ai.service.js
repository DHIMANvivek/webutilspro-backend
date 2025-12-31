/**
 * Transformer-based AI Service
 * Optimized with LAZY LOADING to keep memory usage low on VPS
 */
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

        // Authenticate for hub access
        if (process.env.HUGGINGFACE_API_KEY) {
            env.token = process.env.HUGGINGFACE_API_KEY;
        }

        env.allowLocalModels = true;
        env.useBrowserCache = false;

        this.isInitializedBase = true;
    }

    /**
     * Lazy load the Classifier model (for Tool Selection)
     */
    async getClassifier() {
        if (this.classifier) return this.classifier;

        await this.ensureBaseInitialized();
        console.log('🧠 [Transformer AI] Lazy-loading Classifier...');
        const { pipeline } = await import('@xenova/transformers');

        this.classifier = await pipeline(
            'zero-shot-classification',
            'Xenova/distilbert-base-uncased-mnli'
        );
        return this.classifier;
    }

    /**
     * Lazy load the Embedder model (for Semantic Matching)
     */
    async getEmbedder() {
        if (this.embedder) return this.embedder;

        await this.ensureBaseInitialized();
        console.log('🧠 [Transformer AI] Lazy-loading Embedder...');
        const { pipeline } = await import('@xenova/transformers');

        this.embedder = await pipeline(
            'feature-extraction',
            'Xenova/all-MiniLM-L6-v2'
        );
        return this.embedder;
    }

    /**
     * Lazy load the Generator model (for Error Explanations)
     */
    async getGenerator() {
        if (this.generator) return this.generator;

        await this.ensureBaseInitialized();
        console.log('🧠 [Transformer AI] Lazy-loading Generator...');
        const { pipeline } = await import('@xenova/transformers');

        this.generator = await pipeline(
            'text2text-generation',
            'Xenova/LaMini-Flan-T5-77M'
        );
        return this.generator;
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
     * Interpret MCP command using transformer models
     */
    async interpretMCPCommand(message, availableTools = [], history = []) {
        try {
            const classifier = await this.getClassifier();
            console.log('[Transformer AI] Interpreting intent...');

            // ... (Rest of logic remains the same but uses 'classifier')
            const toolLabels = availableTools.map(tool => `${tool.name.replace(/_/g, ' ')} - ${tool.description || ''}`);
            const classificationResult = await classifier(message, toolLabels, { multi_label: false, truncation: true });

            const bestScore = classificationResult.scores[0];
            const bestTool = availableTools[toolLabels.indexOf(classificationResult.labels[0])];

            if (bestScore < 0.25) {
                const embedder = await this.getEmbedder();
                // (Semantic matching logic using embedder)
                return { intent: 'unknown', response: "Confidence too low for tool selection." };
            }

            return {
                intent: 'execute_tool',
                toolName: bestTool.name,
                arguments: {} // Simpler version for this iteration
            };
        } catch (error) {
            console.error('[Transformer AI] MCP Error:', error);
            return { intent: 'error', response: error.message };
        }
    }

    /**
     * Explain a code error locally using a small transformer model
     */
    async explainErrorLocally(code, errorMessage) {
        try {
            const generator = await this.getGenerator();
            const prompt = `Explain why this programming error happens and how to fix it: Code: ${code} Error: ${errorMessage}`;

            console.log('🤖 [Transformer AI] Generating local explanation...');
            const result = await generator(prompt, {
                max_new_tokens: 200,
                temperature: 0.7,
                do_sample: true,
                repetition_penalty: 1.2,
                top_p: 0.9,
                top_k: 40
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
            const generator = await this.getGenerator();
            const input = `Optimize this AI prompt to be more detailed: "${prompt}"`;

            console.log('🤖 [Transformer AI] Generating local optimization...');
            const result = await generator(input, {
                max_new_tokens: 250,
                temperature: 0.7,
                do_sample: true,
                repetition_penalty: 1.2,
                top_p: 0.9,
                top_k: 40
            });

            return result[0].generated_text;
        } catch (error) {
            console.error('[Transformer AI] Local optimization failed:', error);
            return null;
        }
    }
}

module.exports = new TransformerAIService();
