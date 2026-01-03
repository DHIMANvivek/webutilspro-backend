const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

// Initialize Firebase Admin SDK
let firebaseApp;

const initializeFirebase = () => {
    if (firebaseApp) {
        return firebaseApp;
    }

    try {
        // Method 1: Load from JSON file in config directory (EASIEST!)
        const serviceAccountPath = path.join(__dirname, 'webutilspro-firebase-adminsdk-fbsvc-0302cb5a45.json');

        if (fs.existsSync(serviceAccountPath)) {
            const serviceAccount = require(serviceAccountPath);
            firebaseApp = admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
            });
            console.log('✅ Firebase Admin SDK initialized from JSON file');
            return firebaseApp;
        }

        // Method 2: Environment variable with full JSON
        if (process.env.FIREBASE_SERVICE_ACCOUNT) {
            const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
            firebaseApp = admin.initializeApp({
                credential: admin.credential.cert(serviceAccount),
            });
            console.log('✅ Firebase Admin SDK initialized from environment variable');
            return firebaseApp;
        }

        // Method 3: Individual environment variables
        if (process.env.FIREBASE_PROJECT_ID) {
            firebaseApp = admin.initializeApp({
                credential: admin.credential.cert({
                    projectId: process.env.FIREBASE_PROJECT_ID,
                    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                    privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n'),
                }),
            });
            console.log('✅ Firebase Admin SDK initialized from individual env vars');
            return firebaseApp;
        }

        console.warn('⚠️ Firebase Admin SDK not initialized: Missing credentials');
        console.warn('Please add Firebase service account JSON to /src/config/ or set environment variables');
        return null;
    } catch (error) {
        console.error('❌ Error initializing Firebase Admin SDK:', error.message);
        return null;
    }
};

// Get Firebase Messaging instance
const getMessaging = () => {
    const app = initializeFirebase();
    return app ? admin.messaging() : null;
};

module.exports = {
    initializeFirebase,
    getMessaging,
    admin,
};
