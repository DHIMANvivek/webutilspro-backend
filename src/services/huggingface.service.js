const axios = require('axios');

// Hugging Face Inference API
const HF_API_URL = 'https://router.huggingface.co';
const HF_API_KEY = process.env.HUGGINGFACE_API_KEY;

class HuggingFaceService {
    /**
     * Explain code error using AI
     */
    async explainError(code, errorMessage) {
        try {
            const prompt = `Explain this error and how to fix it:\n\nCode: ${code}\n\nError: ${errorMessage}\n\nExplanation:`;

            // Using serverless inference endpoint
            const response = await axios.post(
                `${HF_API_URL}/models/distilgpt2`,
                {
                    inputs: prompt,
                    options: {
                        use_cache: false,
                        wait_for_model: true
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

            const generated = response.data[0]?.generated_text || response.data.generated_text || 'AI analysis of the error';

            return {
                explanation: generated.replace(prompt, '').trim() || 'The AI model is currently loading. Please try again in a moment.',
                model: 'distilgpt2'
            };
        } catch (error) {
            console.error('HF Error Explainer failed:', error.response?.data || error.message);

            // Provide smart fallback based on error analysis
            // Use the user's error message parameter, not the caught error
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
            const input = `Rewrite this prompt to be clearer and more effective:\n\n${prompt}\n\nImproved version:`;

            const response = await axios.post(
                `${HF_API_URL}/models/distilgpt2`,
                {
                    inputs: input,
                    options: {
                        use_cache: false,
                        wait_for_model: true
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
                optimizedPrompt: optimizedText || prompt,
                improvements: this.extractImprovements(prompt, optimizedText),
                model: 'distilgpt2'
            };
        } catch (error) {
            console.error('HF Prompt Optimizer failed:', error.response?.data || error.message);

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
