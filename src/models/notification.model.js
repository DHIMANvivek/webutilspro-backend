const mongoose = require('mongoose');

// Project Schema - Represents a website/app using push notifications
const projectSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        trim: true,
    },
    apiKey: {
        type: String,
        required: true,
        unique: true,
        index: true,
    },
    firebaseConfig: {
        apiKey: String,
        authDomain: String,
        projectId: String,
        storageBucket: String,
        messagingSenderId: String,
        appId: String,
        vapidKey: String, // Web Push certificate key
    },
    settings: {
        defaultIcon: String,
        defaultBadge: String,
        requireInteraction: { type: Boolean, default: false },
        allowedOrigins: [String], // For CORS
    },
    owner: {
        email: String,
        userId: String, // For future authentication
    },
    stats: {
        totalSubscribers: { type: Number, default: 0 },
        totalSent: { type: Number, default: 0 },
        totalClicked: { type: Number, default: 0 },
    },
    createdAt: {
        type: Date,
        default: Date.now,
    },
    updatedAt: {
        type: Date,
        default: Date.now,
    },
});

// Subscriber Schema - Represents a user who subscribed to notifications
const subscriberSchema = new mongoose.Schema({
    projectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project',
        required: true,
        index: true,
    },
    token: {
        type: String,
        required: true,
        unique: true,
        index: true,
    },
    endpoint: String, // For debugging
    metadata: {
        userAgent: String,
        platform: String,
        browser: String,
        subscribedUrl: String,
        tags: [String], // For segmentation
    },
    preferences: {
        enabled: { type: Boolean, default: true },
        categories: [String], // Optional: user can choose notification types
    },
    subscribedAt: {
        type: Date,
        default: Date.now,
    },
    lastActive: {
        type: Date,
        default: Date.now,
    },
});

// Notification Schema - Represents a sent notification
const notificationSchema = new mongoose.Schema({
    projectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project',
        required: true,
        index: true,
    },
    title: {
        type: String,
        required: true,
    },
    body: {
        type: String,
        required: true,
    },
    icon: String,
    image: String,
    badge: String,
    url: String, // Click action URL
    actions: [{
        action: String,
        title: String,
        icon: String,
    }],
    targeting: {
        type: { type: String, enum: ['all', 'url', 'tags', 'tokens'], default: 'all' },
        filters: {
            url: String,
            tags: [String],
            tokens: [String],
        },
    },
    status: {
        type: String,
        enum: ['draft', 'scheduled', 'sending', 'sent', 'failed'],
        default: 'draft',
    },
    scheduledFor: Date,
    stats: {
        targetCount: { type: Number, default: 0 },
        sentCount: { type: Number, default: 0 },
        deliveredCount: { type: Number, default: 0 },
        clickedCount: { type: Number, default: 0 },
        failedCount: { type: Number, default: 0 },
    },
    createdBy: String,
    createdAt: {
        type: Date,
        default: Date.now,
    },
    sentAt: Date,
});

// Analytics Event Schema - Track individual notification events
const analyticsEventSchema = new mongoose.Schema({
    projectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project',
        required: true,
        index: true,
    },
    notificationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Notification',
        index: true,
    },
    subscriberId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subscriber',
    },
    eventType: {
        type: String,
        enum: ['sent', 'delivered', 'clicked', 'dismissed', 'failed'],
        required: true,
        index: true,
    },
    metadata: {
        errorMessage: String,
        clickedUrl: String,
        actionClicked: String,
    },
    timestamp: {
        type: Date,
        default: Date.now,
        index: true,
    },
});

// Indexes for performance
projectSchema.index({ 'owner.email': 1 });
subscriberSchema.index({ projectId: 1, 'metadata.tags': 1 });
subscriberSchema.index({ projectId: 1, 'metadata.subscribedUrl': 1 });
notificationSchema.index({ projectId: 1, status: 1 });
notificationSchema.index({ scheduledFor: 1, status: 1 });
analyticsEventSchema.index({ projectId: 1, timestamp: -1 });
analyticsEventSchema.index({ notificationId: 1, eventType: 1 });

// Create models
const Project = mongoose.model('Project', projectSchema);
const Subscriber = mongoose.model('Subscriber', subscriberSchema);
const Notification = mongoose.model('Notification', notificationSchema);
const AnalyticsEvent = mongoose.model('AnalyticsEvent', analyticsEventSchema);

module.exports = {
    Project,
    Subscriber,
    Notification,
    AnalyticsEvent,
};
