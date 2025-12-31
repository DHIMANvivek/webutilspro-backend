const axios = require('axios');
const TransformerAIService = require('./transformer-ai.service');

const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
const HF_ROUTER_URL = 'https://router.huggingface.co/models';
const HF_STANDARD_URL = 'https://api-inference.huggingface.co/models';

class HuggingFaceService {
    /**
     * Helper to call AI with failover logic (Router -> Standard -> Local)
     */
    async callAI(payload, isChatFormat = false) {
        // Prepare prompt format for Mistral
        const mistralPrompt = isChatFormat ?
            `<s>[INST] ${payload.messages[0].content}\n\n${payload.messages[1].content} [/INST]` :
            payload.inputs;

        const requestPayload = {
            inputs: mistralPrompt,
            parameters: {
                max_new_tokens: payload.max_tokens || 500,
                temperature: payload.temperature || 0.7
            }
        };

        // 1. Try Router first (Modern)
        try {
            console.log('🤖 Attempting AI call via Router...');
            const response = await axios.post(
                `${HF_ROUTER_URL}/mistralai/Mistral-7B-Instruct-v0.3`,
                requestPayload,
                {
                    headers: { 'Authorization': `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
                    timeout: 20000
                }
            );

            const text = response.data[0]?.generated_text || response.data.generated_text;
            return (text || '').replace(mistralPrompt, '').trim();
        } catch (error) {
            const errorMsg = error.response?.data?.error || error.message || '';
            console.warn(`⚠️ Router attempt failed: ${errorMsg}`);

            // 2. Fallback to Standard Endpoint (using direct model URL to avoid 410)
            if (error.code === 'ENOTFOUND' || errorMsg.includes('no longer supported') || error.response?.status === 404) {
                try {
                    console.log('🔄 Routing failed. Falling back to Standard API Model endpoint...');
                    const standardResponse = await axios.post(
                        `${HF_STANDARD_URL}/mistralai/Mistral-7B-Instruct-v0.3`,
                        requestPayload,
                        {
                            headers: { 'Authorization': `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
                            timeout: 30000
                        }
                    );
                    const text = standardResponse.data[0]?.generated_text || standardResponse.data.generated_text;
                    return (text || '').replace(mistralPrompt, '').trim();
                } catch (stdError) {
                    console.error('❌ Standard API also failed:', stdError.response?.data || stdError.message);
                    throw stdError;
                }
            }
            throw error;
        }
    }

    /**
     * Explain code error using AI
     */
    async explainError(code, errorMessage) {
        try {
            const systemPrompt = "You are an expert software engineer. Explain why this error is happening and provide clear fix steps.";
            const userPrompt = `Code:\n${code}\n\nError:\n${errorMessage}`;

            const explanation = await this.callAI({
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                max_tokens: 500,
                temperature: 0.7
            }, true);

            return {
                explanation: explanation.trim(),
                model: 'mistralai/Mistral-7B-Instruct-v0.3'
            };
        } catch (error) {
            console.error('HF Error Explainer remote failure, trying local transformer...');

            // 3. Last resort: Local Transformer
            const localAnalysis = await TransformerAIService.explainErrorLocally(code, errorMessage);

            return {
                explanation: localAnalysis || this.analyzeError(code, errorMessage),
                model: localAnalysis ? 'local-transformer' : 'rule-based',
                isFallback: true
            };
        }
    }

    /**
     * Optimize prompt using AI
     */
    async optimizePrompt(prompt) {
        try {
            const systemPrompt = "You are an expert prompt engineer. Enhance this prompt for better AI results. Return only the optimized text.";
            const userPrompt = `Prompt: "${prompt}"`;

            const optimizedText = await this.callAI({
                messages: [
                    { role: 'system', content: systemPrompt },
                    { role: 'user', content: userPrompt }
                ],
                max_tokens: 500,
                temperature: 0.7
            }, true);

            return {
                originalPrompt: prompt,
                optimizedPrompt: optimizedText.trim(),
                improvements: this.extractImprovements(prompt, optimizedText),
                model: 'mistralai/Mistral-7B-Instruct-v0.3'
            };
        } catch (error) {
            console.error('HF Prompt Optimizer remote failure, trying local transformer...');

            // 3. Last resort: Local Transformer
            const localOptimized = await TransformerAIService.optimizePromptLocally(prompt);

            return {
                originalPrompt: prompt,
                optimizedPrompt: localOptimized || this.createBetterPrompt(prompt),
                improvements: [{ category: 'Structure', explanation: localOptimized ? 'AI-powered local enhancement' : 'Standard structural optimization' }],
                model: localOptimized ? 'local-transformer' : 'rule-based',
                isFallback: true
            };
        }
    }

    /**
     * Legacy rule-based analysis (Safety net for the safety net)
     */
    analyzeError(code, errorMessage) {
        const errorLower = errorMessage.toLowerCase();
        if (errorLower.includes('undefined') || errorLower.includes('is not defined')) {
            return `Variable or function not defined. Check your declarations and for any typos.`;
        }
        if (errorLower.includes('null') || errorLower.includes('cannot read propert')) {
            return `Trying to access a property of null or undefined. Use optional chaining (?.).`;
        }
        if (errorLower.includes('syntax')) {
            return `Syntax error. Check for missing brackets, quotes, or semicolons.`;
        }
        return `An error occurred. Review the line number mentioned and check for recent changes.`;
    }

    createBetterPrompt(originalPrompt) {
        return originalPrompt.length < 50 ?
            `${originalPrompt}\n\nProvide a detailed response with examples.` :
            `${originalPrompt}\n\nEnsure the response is structured and follows best practices.`;
    }

    extractImprovements(original, optimized) {
        if (optimized.length > original.length) return [{ category: 'Detail', explanation: 'Added more context' }];
        return [{ category: 'Clarity', explanation: 'Refined phrasing' }];
    }
}

module.exports = new HuggingFaceService();