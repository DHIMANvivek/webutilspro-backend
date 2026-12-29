const Contact = require('../models/Contact');

/**
 * Handle contact form submission
 */
exports.submitContact = async (req, res, next) => {
    try {
        const { name, email, subject, message } = req.body;
        const isText = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max;

        if (!isText(name, 200) || !isText(email, 300) || !isText(subject, 300) || !isText(message, 20000)) {
            return res.status(400).json({
                error: 'Validation Error',
                message: 'All fields are required, and the message can have up to 20,000 characters.'
            });
        }

        // Create contact record
        const contact = new Contact({
            name,
            email,
            subject,
            message
        });

        await contact.save();

        res.status(201).json({
            success: true,
            message: 'Your message has been received. We will get back to you soon.'
        });
    } catch (error) {
        console.error('Contact Form Error:', error.message);
        res.status(500).json({
            error: 'Server Error',
            message: 'Failed to submit contact form. Please try again later.'
        });
    }
};
