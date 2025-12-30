const CryptoJS = require('crypto-js');

/**
 * Encryption service for sensitive data
 * Uses AES-256 encryption
 */
class EncryptionService {
    constructor() {
        this.secret = process.env.SESSION_SECRET || 'your-secret-key-change-this';

        if (this.secret === 'your-secret-key-change-this') {
            console.warn('⚠️  WARNING: Using default SESSION_SECRET. Set a secure secret in production!');
        }
    }

    /**
     * Encrypt data using AES-256
     */
    encrypt(data) {
        try {
            const jsonString = JSON.stringify(data);
            const encrypted = CryptoJS.AES.encrypt(jsonString, this.secret).toString();
            return encrypted;
        } catch (error) {
            console.error('Encryption failed:', error);
            throw new Error('Failed to encrypt data');
        }
    }

    /**
     * Decrypt data
     */
    decrypt(encryptedData) {
        try {
            const decrypted = CryptoJS.AES.decrypt(encryptedData, this.secret);
            const jsonString = decrypted.toString(CryptoJS.enc.Utf8);
            return JSON.parse(jsonString);
        } catch (error) {
            console.error('Decryption failed:', error);
            throw new Error('Failed to decrypt data');
        }
    }

    /**
     * Verify encrypted data is valid
     */
    isValid(encryptedData) {
        try {
            this.decrypt(encryptedData);
            return true;
        } catch {
            return false;
        }
    }
}

module.exports = new EncryptionService();
