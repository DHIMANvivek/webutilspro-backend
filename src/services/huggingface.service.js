const axios = require('axios');
const TransformerAIService = require('./transformer-ai.service');

const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;

// Domains to try in order of preference
const HF_DOMAINS = [
    'https://router.huggingface.co',
    'https://api-inference.huggingface.co',
    'https://huggingface.co/api/inference-proxy' // Some firewalls only allow main domain
];

class HuggingFaceService {
    /**
     * Helper to call AI with aggressive failover (Router -> Legacy -> Proxy -> Local)
     */
    async callAI(payload, isChatFormat = false) {
        let lastError = null;

        for (const baseUrl of HF_DOMAINS) {
            try {
                console.log(`🤖 Attempting AI call via ${baseUrl}...`);

                // Construct URL based on endpoint type
                let url;
                let data;

                if (baseUrl.includes('/v1')) {
                    // OpenAI-style chat completions (if supported by domain)
                    url = `${baseUrl}/chat/completions`;
                    data = {
                        model: 'mistralai/Mistral-7B-Instruct-v0.3',
                        messages: payload.messages,
                        max_tokens: payload.max_tokens || 500,
                        temperature: payload.temperature || 0.7
                    };
                } else {
                    // Standard Model API
                    url = `${baseUrl}/models/mistralai/Mistral-7B-Instruct-v0.3`;
                    const mistralPrompt = isChatFormat ?
                        `<s>[INST] ${payload.messages[0].content}\n\n${payload.messages[1].content} [/INST]` :
                        payload.inputs;

                    data = {
                        inputs: mistralPrompt,
                        parameters: {
                            max_new_tokens: payload.max_tokens || 500,
                            temperature: payload.temperature || 0.7,
                            return_full_text: false
                        }
                    };
                }

                const response = await axios.post(url, data, {
                    headers: { 'Authorization': `Bearer ${HF_API_KEY}`, 'Content-Type': 'application/json' },
                    timeout: 25000
                });

                // Extract response based on format
                if (response.data.choices) {
                    return response.data.choices[0].message.content;
                } else {
                    const text = response.data[0]?.generated_text || response.data.generated_text || '';
                    // Clean up prompt if it was returned
                    const prompt = data.inputs || '';
                    return text.replace(prompt, '').trim();
                }

            } catch (error) {
                lastError = error;
                const errorMsg = error.response?.data?.error || error.message || '';
                console.warn(`⚠️ Attempt on ${baseUrl} failed: ${errorMsg}`);

                // If it's a 401/403, no point in retrying other domains with same key
                if (error.response?.status === 401 || error.response?.status === 403) {
                    throw error;
                }

                // Continue to next domain for DNS or "Gone" errors
            }
        }

        throw lastError || new Error('All remote AI endpoints failed');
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
            console.error('HF Remote AI failed, initiating local transformer fallback...');

            try {
                const localAnalysis = await TransformerAIService.explainErrorLocally(code, errorMessage);
                if (localAnalysis) {
                    return {
                        explanation: localAnalysis,
                        model: 'local-transformer',
                        isFallback: true
                    };
                }
            } catch (localError) {
                console.error('Local transformer also failed:', localError.message);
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
            console.error('HF Remote AI failed, initiating local transformer fallback...');

            try {
                const localOptimized = await TransformerAIService.optimizePromptLocally(prompt);
                if (localOptimized) {
                    return {
                        originalPrompt: prompt,
                        optimizedPrompt: localOptimized,
                        improvements: [{ category: 'AI', explanation: 'Local transformer enhancement' }],
                        model: 'local-transformer',
                        isFallback: true
                    };
                }
            } catch (localError) {
                console.error('Local transformer also failed:', localError.message);
            }

            return {
                originalPrompt: prompt,
                optimizedPrompt: this.createBetterPrompt(prompt),
                improvements: [{ category: 'Structure', explanation: 'Rule-based formatting' }],
                model: 'rule-based',
                isFallback: true
            };
        }
    }

    /**
     * Legacy rule-based analysis (Final safety net)
     */
    analyzeError(code, errorMessage) {
        const errorLower = (errorMessage || '').toLowerCase();
        if (errorLower.includes('undefined') || errorLower.includes('is not defined')) {
            return `Variable or function not defined. Check your declarations and for any typos.`;
        }
        if (errorLower.includes('null') || errorLower.includes('cannot read propert')) {
            return `Trying to access a property of null or undefined. Use optional chaining (?.).`;
        }
        if (errorLower.includes('syntax')) {
            return `Syntax error. Check for missing brackets, quotes, or semicolons.`;
        }
        return `An error occurred. Review the line number mentioned and check for recent changes. Trace values using console.log() if possible.`;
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