const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

class QRCodeController {
    /**
     * Upload an image to be used in a QR code
     */
    async uploadImage(req, res) {
        try {
            const { image } = req.body; // Expecting base64 string

            if (!image) {
                return res.status(400).json({ error: 'No image data provided' });
            }

            // Remove header if it exists
            const base64Data = image.replace(/^data:image\/\w+;base64,/, '');
            const extension = image.match(/^data:image\/(\w+);base64,/)?.[1] || 'png';
            const buffer = Buffer.from(base64Data, 'base64');

            // Ensure directory exists
            // In Lambda, use /tmp for writable storage
            const isLambda = !!process.env.AWS_EXECUTION_ENV || !!process.env.LAMBDA_TASK_ROOT;
            const uploadDir = isLambda
                ? '/tmp/uploads/qrcodes'
                : path.join(__dirname, '../../public/uploads/qrcodes');

            if (!fs.existsSync(uploadDir)) {
                fs.mkdirSync(uploadDir, { recursive: true });
            }

            const fileName = `qr-image-${uuidv4()}.${extension}`;
            const filePath = path.join(uploadDir, fileName);

            fs.writeFileSync(filePath, buffer);

            const backendUrl = process.env.BACKEND_URL || `${req.protocol}://${req.get('host')}`;
            const imageUrl = `${backendUrl}/uploads/qrcodes/${fileName}`;

            return res.json({
                success: true,
                imageUrl,
                message: 'Image uploaded successfully'
            });
        } catch (error) {
            console.error('QR Image Upload Error:', error);
            return res.status(500).json({ error: 'Failed to upload image' });
        }
    }
}

module.exports = new QRCodeController();
