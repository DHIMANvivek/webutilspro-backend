const HuggingFaceService = require('../services/huggingface.service');

/**
 * Optimize prompt using AI
 */
exports.optimizePrompt = async (req, res, next) => {
    try {
        const { prompt } = req.body;

        // Validation
        if (!prompt || prompt.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Prompt is required'
            });
        }

        // Call AI service
        const aiResponse = await HuggingFaceService.optimizePrompt(prompt);

        // Transform to match frontend expectations
        const response = {
            success: true,
            data: {
                optimizedPrompt: aiResponse.optimizedPrompt || prompt,
                improvements: aiResponse.improvements || [],
                tips: [
                    'Be specific about what you want',
                    'Provide context about your goal',
                    'Use clear, direct language',
                    'Specify the format you want'
                ]
            },
            cached: req.cacheHit || false
        };

        res.json(response);
    } catch (error) {
        console.error('❌ Error:', error);
        next(error);
    }
};
