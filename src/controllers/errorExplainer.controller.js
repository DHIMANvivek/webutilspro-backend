const HuggingFaceService = require('../services/huggingface.service');

/**
 * Explain code error using AI
 */
exports.explainError = async (req, res, next) => {
    try {
        const { code, error } = req.body;

        // Validation
        if (!error || error.trim().length === 0) {
            return res.status(400).json({
                success: false,
                error: 'Error message is required'
            });
        }

        // Call AI service
        const aiResponse = await HuggingFaceService.explainError(code || '', error);

        // Transform to match frontend expectations
        const response = {
            success: true,
            data: {
                explanation: aiResponse.explanation || 'Unable to generate explanation',
                possibleCauses: [
                    'Check the error message details',
                    'Review the code context',
                    'Verify variable definitions and types'
                ],
                solution: {
                    steps: [
                        'Read the AI explanation above',
                        'Check the specific error location',
                        'Apply suggested fixes',
                        'Test the corrected code'
                    ],
                    codeExample: undefined
                },
                prevention: [
                    'Use proper error handling',
                    'Add input validation',
                    'Test edge cases'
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
