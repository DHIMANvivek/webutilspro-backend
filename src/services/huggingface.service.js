const axios = require('axios');

const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
const HF_ROUTER_URL = 'https://router.huggingface.co/models';
const HF_STANDARD_URL = 'https://api-inference.huggingface.co/v1/chat/completions';

class HuggingFaceService {
    /**
     * Helper to call AI with failover logic
     */
    async callAI(payload, isChatFormat = false) {
        // Try Router first (Modern)
        try {
            console.log('🤖 Attempting AI call via Router...');
            const routerPayload = isChatFormat ?
                { inputs: `<s>[INST] ${payload.messages[0].content}\n\n${payload.messages[1].content} [/INST]`, parameters: { max_new_tokens: payload.max_tokens, temperature: payload.temperature } } :
                payload;

            const response = await axios.post(
                `${HF_ROUTER_URL}/mistralai/Mistral-7B-Instruct-v0.3`,
                routerPayload,
                {
                    headers: { 'Authorization': `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
                    timeout: 20000
                }
            );

            const text = response.data[0]?.generated_text || response.data.generated_text;
            // Clean up the prompt from response if present
            return text.replace(routerPayload.inputs, '').trim();
        } catch (error) {
            const errorMsg = error.response?.data?.error || error.message || '';
            console.warn(`⚠️ Router attempt failed: ${errorMsg}`);

            // If DNS fail or "not supported", try Standard Endpoint
            if (error.code === 'ENOTFOUND' || errorMsg.includes('no longer supported') || error.response?.status === 404) {
                console.log('🔄 Routing failed. Falling back to Standard API...');
                const standardResponse = await axios.post(
                    HF_STANDARD_URL,
                    {
                        model: 'mistralai/Mistral-7B-Instruct-v0.3',
                        messages: payload.messages,
                        max_tokens: payload.max_tokens,
                        temperature: payload.temperature
                    },
                    {
                        headers: { 'Authorization': `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
                        timeout: 30000
                    }
                );
                return standardResponse.data.choices?.[0]?.message?.content || '';
            }
            throw error; // Re-throw if it's another type of error (like 401/429)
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
            console.error('HF Error Explainer final failure:', error.message);

            if (error.message?.includes('loading') || error.response?.data?.error?.includes('loading')) {
                return {
                    explanation: "AI model is warming up. Please try again in 30s.",
                    model: 'mistralai',
                    isLoading: true
                };
            }

            return {
                explanation: this.analyzeError(code, errorMessage),
                model: 'rule-based',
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
            console.error('HF Prompt Optimizer final failure:', error.message);
            return {
                originalPrompt: prompt,
                optimizedPrompt: this.createBetterPrompt(prompt),
                improvements: [{ category: 'Structure', explanation: 'Added standard AI prompt formatting' }],
                model: 'rule-based',
                isFallback: true
            };
        }
    }

    analyzeError(code, errorMessage) {
        const errorLower = errorMessage.toLowerCase();
        if (errorLower.includes('undefined') || errorLower.includes('is not defined')) {
            return `Variable/function not defined. Check declarations and typos.`;
        }
        if (errorLower.includes('null') || errorLower.includes('cannot read propert')) {
            return `Property access on null/undefined. Use optional chaining (?.).`;
        }
        return `Error detected. Check line number and recent changes. Trace values with console.log().`;
    }

    createBetterPrompt(originalPrompt) {
        return originalPrompt.length < 50 ?
            `${originalPrompt}\n\nProvide a detailed response with examples and best practices.` :
            `${originalPrompt}\n\nEnsure the response is comprehensive and structured.`;
    }

    extractImprovements(original, optimized) {
        if (optimized.length > original.length) return [{ category: 'Detail', explanation: 'Added more context' }];
        return [{ category: 'Clarity', explanation: 'Refined wording' }];
    }
}

module.exports = new HuggingFaceService();
