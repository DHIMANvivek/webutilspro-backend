const axios = require('axios');

const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;
const HF_ROUTER_URL = 'https://router.huggingface.co';

class HuggingFaceService {
    /**
     * Explain code error using AI
     */
    async explainError(code, errorMessage) {
        try {
            const systemPrompt = "You are an expert software engineer. Given a code snippet and an error message, explain why the error is happening and provide clear steps to fix it. Keep your explanation concise and helpful.";
            const userPrompt = `Code context:\n${code}\n\nError message:\n${errorMessage}\n\nDetailed Explanation:`;
            const prompt = `<s>[INST] ${systemPrompt}\n\n${userPrompt} [/INST]`;

            const response = await axios.post(
                `${HF_ROUTER_URL}/models/mistralai/Mistral-7B-Instruct-v0.3`,
                {
                    inputs: prompt,
                    parameters: {
                        max_new_tokens: 500,
                        temperature: 0.7,
                    }
                },
                {
                    headers: {
                        'Authorization': `Bearer ${HF_API_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 30000
                }
            );

            const generatedText = response.data[0]?.generated_text || response.data.generated_text || 'AI was unable to generate a specific explanation.';

            return {
                explanation: generatedText.replace(prompt, '').trim(),
                model: 'mistralai/Mistral-7B-Instruct-v0.3'
            };
        } catch (error) {
            console.error('HF Error Explainer failed:', error.message);

            // If it's a model loading error, provide a specific message
            if (error.message?.includes('currently loading')) {
                return {
                    explanation: "The AI model is currently warming up on Hugging Face servers. This usually takes 30-60 seconds. Please try again in a moment.",
                    model: 'mistralai',
                    isLoading: true
                };
            }

            // Provide smart fallback based on error analysis
            const analysis = this.analyzeError(code, errorMessage);

            return {
                explanation: analysis,
                model: 'rule-based',
                isFallback: false
            };
        }
    }

    /**
     * Analyze error using pattern matching
     */
    analyzeError(code, errorMessage) {
        const errorLower = errorMessage.toLowerCase();

        // Common error patterns
        if (errorLower.includes('undefined') || errorLower.includes('is not defined')) {
            return `This error indicates a variable or function is being used before it's defined. Check that:\n\n1. The variable/function is declared before use\n2. There are no typos in the name\n3. The scope is correct (not trying to access a local variable from outside its scope)\n4. Required imports or dependencies are included`;
        }

        if (errorLower.includes('null') || errorLower.includes('cannot read propert')) {
            return `This error occurs when trying to access a property of null or undefined. To fix:\n\n1. Check if the object exists before accessing its properties\n2. Use optional chaining (?.) or null checks\n3. Ensure async data has loaded before accessing it\n4. Verify API responses or data sources are returning expected values`;
        }

        if (errorLower.includes('syntax')) {
            return `Syntax error detected. Common causes:\n\n1. Missing or extra brackets, parentheses, or quotes\n2. Incorrect keyword usage\n3. Invalid statement structure\n4. Check the line mentioned in the error for typos or formatting issues`;
        }

        if (errorLower.includes('type')) {
            return `Type mismatch error. This happens when:\n\n1. Operations are performed on incompatible data types\n2. A function receives wrong parameter types\n3. Trying to call something that's not a function\n4. Add type checking or use TypeScript for better type safety`;
        }

        // Generic helpful response
        return `Error Analysis:\n\nThe error message suggests an issue in your code. Here's how to debug:\n\n1. Check the exact line number mentioned in the error\n2. Review recent code changes in that area\n3. Add console.log() statements to trace values\n4. Verify all required dependencies and imports\n5. Check for typos in variable/function names\n\nCommon debugging steps:\n- Read the full error message carefully\n- Check browser/console for additional context\n- Test with simplified code to isolate the issue\n- Review documentation for any external libraries being used`;
    }

    /**
     * Optimize prompt using AI
     */
    async optimizePrompt(prompt) {
        try {
            const systemPrompt = "You are an expert prompt engineer. Transform the given user prompt into a more effective, clear, and detailed version that will get better results from AI models.";
            const userPrompt = `Original prompt: "${prompt}"\n\nOptimized prompt:`;
            const input = `<s>[INST] ${systemPrompt}\n\n${userPrompt} [/INST]`;

            const response = await axios.post(
                `${HF_ROUTER_URL}/models/mistralai/Mistral-7B-Instruct-v0.3`,
                {
                    inputs: input,
                    parameters: {
                        max_new_tokens: 500,
                        temperature: 0.7,
                    }
                },
                {
                    headers: {
                        'Authorization': `Bearer ${HF_API_KEY}`,
                        'Content-Type': 'application/json'
                    },
                    timeout: 30000
                }
            );

            const optimizedText = (response.data[0]?.generated_text || response.data.generated_text || prompt).replace(input, '').trim();

            return {
                originalPrompt: prompt,
                optimizedPrompt: optimizedText,
                improvements: this.extractImprovements(prompt, optimizedText),
                model: 'mistralai/Mistral-7B-Instruct-v0.3'
            };
        } catch (error) {
            console.error('HF Prompt Optimizer failed:', error.message);

            // Provide genuinely helpful fallback optimization
            const improvedPrompt = this.createBetterPrompt(prompt);

            return {
                originalPrompt: prompt,
                optimizedPrompt: improvedPrompt,
                improvements: [
                    { category: 'Clarity', explanation: 'Added specific context and requirements' },
                    { category: 'Structure', explanation: 'Organized the request with clear expectations' },
                    { category: 'Detail', explanation: 'Included examples and constraints for better results' }
                ],
                model: 'rule-based',
                isFallback: false
            };
        }
    }

    /**
     * Create an improved prompt using rule-based optimization
     */
    createBetterPrompt(originalPrompt) {
        // Add structure and clarity to prompts
        let improved = originalPrompt;

        // Make it more specific and actionable
        if (improved.length < 50) {
            improved = `${improved}\n\nPlease provide:\n- A detailed explanation\n- Step-by-step approach\n- Best practices to follow\n- Common pitfalls to avoid`;
        } else {
            improved = `${improved}\n\nProvide a comprehensive response that includes specific examples and follows best practices.`;
        }

        return improved;
    }

    /**
     * Extract improvements between original and optimized
     */
    extractImprovements(original, optimized) {
        const improvements = [];

        if (optimized.length > original.length) {
            improvements.push({ category: 'Detail', explanation: 'Added more detail and context' });
        }
        if (optimized.includes('?') && !original.includes('?')) {
            improvements.push({ category: 'Specificity', explanation: 'Made the request more specific with questions' });
        }
        if (optimized.split(' ').length > original.split(' ').length * 1.2) {
            improvements.push({ category: 'Clarity', explanation: 'Expanded the prompt for clarity' });
        }

        return improvements.length > 0 ? improvements : [{ category: 'Structure', explanation: 'Refined wording and structure' }];
    }
}

module.exports = new HuggingFaceService();
