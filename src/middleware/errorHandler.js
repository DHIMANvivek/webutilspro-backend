const errorHandler = (err, req, res, next) => {
    const statusCode = err.statusCode || err.status || 500;
    // Only our own faults. The other ones carry what the visitor sent, and that has no place in a log file.
    if (statusCode >= 500) console.error('❌ Error:', err.stack || err);

    // Mongoose validation error
    if (err.name === 'ValidationError') {
        return res.status(400).json({
            error: 'Validation Error',
            message: err.message
        });
    }

    // Mongoose cast error
    if (err.name === 'CastError') {
        return res.status(400).json({
            error: 'Invalid ID',
            message: 'Invalid ID format'
        });
    }

    // Hugging Face API error
    if (err.response?.status) {
        return res.status(err.response.status).json({
            error: 'AI Service Error',
            message: err.response.data?.error || 'Failed to process AI request'
        });
    }

    // Default error
    res.status(statusCode).json({
        error: err.message || 'Internal Server Error',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
};

module.exports = errorHandler;
