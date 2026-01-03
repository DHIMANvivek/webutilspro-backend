const crypto = require('crypto');
const { Project, Subscriber, Notification, AnalyticsEvent } = require('../models/notification.model');
const notificationService = require('../services/notification.service');

/**
 * Create a new project
 */
const createProject = async (req, res) => {
    try {
        const { name, firebaseConfig, ownerEmail } = req.body;

        if (!name || !firebaseConfig) {
            return res.status(400).json({
                success: false,
                message: 'Project name and Firebase config are required',
            });
        }

        // Generate unique API key
        const apiKey = 'pn_' + crypto.randomBytes(32).toString('hex');

        const project = await Project.create({
            name,
            apiKey,
            firebaseConfig,
            owner: {
                email: ownerEmail,
            },
        });

        res.status(201).json({
            success: true,
            project: {
                id: project._id,
                name: project.name,
                apiKey: project.apiKey,
                createdAt: project.createdAt,
            },
        });
    } catch (error) {
        console.error('Error creating project:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create project',
            error: error.message,
        });
    }
};

/**
 * Get all projects for a user
 */
const getProjects = async (req, res) => {
    try {
        const { email } = req.query;

        const query = email ? { 'owner.email': email } : {};
        const projects = await Project.find(query)
            .select('-firebaseConfig') // Don't expose Firebase config in list
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            projects,
        });
    } catch (error) {
        console.error('Error fetching projects:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch projects',
            error: error.message,
        });
    }
};

/**
 * Get a single project by ID
 */
const getProject = async (req, res) => {
    try {
        const { projectId } = req.params;
        const project = await Project.findById(projectId);

        if (!project) {
            return res.status(404).json({
                success: false,
                message: 'Project not found',
            });
        }

        res.json({
            success: true,
            project,
        });
    } catch (error) {
        console.error('Error fetching project:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch project',
            error: error.message,
        });
    }
};

// Update project (including Firebase config)
const updateProject = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { name, firebaseConfig } = req.body;

        const project = await Project.findById(projectId);
        if (!project) {
            return res.status(404).json({
                success: false,
                message: 'Project not found',
            });
        }

        // Update fields if provided
        if (name) project.name = name;
        if (firebaseConfig) project.firebaseConfig = firebaseConfig;

        await project.save();

        res.json({
            success: true,
            message: 'Project updated successfully',
            project,
        });
    } catch (error) {
        console.error('Error updating project:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update project',
            error: error.message,
        });
    }
};

/**
 * Subscribe a user to push notifications
 */
const subscribe = async (req, res) => {
    try {
        const { token, apiKey, metadata, url, userAgent } = req.body;

        if (!token || !apiKey) {
            return res.status(400).json({
                success: false,
                message: 'Token and API key are required',
            });
        }

        // Find project by API key
        const project = await Project.findOne({ apiKey });
        if (!project) {
            return res.status(404).json({
                success: false,
                message: 'Invalid API key',
            });
        }

        // Check if subscriber already exists
        let subscriber = await Subscriber.findOne({ token, projectId: project._id });

        if (subscriber) {
            // Update last active time
            subscriber.lastActive = new Date();
            if (metadata) {
                subscriber.metadata = { ...subscriber.metadata, ...metadata };
            }
            if (url) {
                subscriber.metadata.subscribedUrl = url;
            }
            if (userAgent) {
                subscriber.metadata.userAgent = userAgent;
            }
            await subscriber.save();
        } else {
            // Create new subscriber
            subscriber = await Subscriber.create({
                token,
                projectId: project._id,
                metadata: {
                    ...metadata,
                    subscribedUrl: url,
                    userAgent,
                },
            });

            // Update project subscriber count
            await Project.findByIdAndUpdate(project._id, {
                $inc: { 'stats.totalSubscribers': 1 },
            });
        }

        res.json({
            success: true,
            subscriber: {
                id: subscriber._id,
                subscribedAt: subscriber.subscribedAt,
            },
        });
    } catch (error) {
        console.error('Error subscribing:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to subscribe',
            error: error.message,
        });
    }
};

/**
 * Unsubscribe a user
 */
const unsubscribe = async (req, res) => {
    try {
        const { token } = req.params;

        const subscriber = await Subscriber.findOneAndDelete({ token });

        if (subscriber) {
            // Update project subscriber count
            await Project.findByIdAndUpdate(subscriber.projectId, {
                $inc: { 'stats.totalSubscribers': -1 },
            });
        }

        res.json({
            success: true,
            message: 'Unsubscribed successfully',
        });
    } catch (error) {
        console.error('Error unsubscribing:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to unsubscribe',
            error: error.message,
        });
    }
};

/**
 * Get subscribers for a project
 */
const getSubscribers = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { page = 1, limit = 50, search, tags } = req.query;

        const query = { projectId };

        if (search) {
            query['metadata.subscribedUrl'] = new RegExp(search, 'i');
        }

        if (tags) {
            query['metadata.tags'] = { $in: tags.split(',') };
        }

        const subscribers = await Subscriber.find(query)
            .sort({ subscribedAt: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit)
            .select('-token'); // Don't expose tokens

        const count = await Subscriber.countDocuments(query);

        res.json({
            success: true,
            subscribers,
            pagination: {
                total: count,
                page: parseInt(page),
                pages: Math.ceil(count / limit),
            },
        });
    } catch (error) {
        console.error('Error fetching subscribers:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch subscribers',
            error: error.message,
        });
    }
};

/**
 * Create and send a notification
 */
const sendNotification = async (req, res) => {
    try {
        const { projectId, title, body, icon, image, url, targeting, scheduleFor } = req.body;

        // Verify API key
        const apiKey = req.headers['x-api-key'];
        const project = await Project.findOne({ _id: projectId, apiKey });

        if (!project) {
            return res.status(401).json({
                success: false,
                message: 'Invalid API key or project ID',
            });
        }

        if (!title || !body) {
            return res.status(400).json({
                success: false,
                message: 'Title and body are required',
            });
        }

        // Create notification
        const notification = await Notification.create({
            projectId,
            title,
            body,
            icon: icon || project.settings?.defaultIcon,
            image,
            url,
            targeting: targeting || { type: 'all' },
            status: scheduleFor ? 'scheduled' : 'draft',
            scheduledFor: scheduleFor ? new Date(scheduleFor) : null,
        });

        // If not scheduled, send immediately
        if (!scheduleFor) {
            const result = await notificationService.sendNotification(notification._id);
            return res.json({
                success: true,
                notification: {
                    id: notification._id,
                    ...result,
                },
            });
        }

        res.json({
            success: true,
            notification: {
                id: notification._id,
                status: 'scheduled',
                scheduledFor: notification.scheduledFor,
            },
        });
    } catch (error) {
        console.error('Error sending notification:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to send notification',
            error: error.message,
        });
    }
};

/**
 * Get notifications for a project
 */
const getNotifications = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { page = 1, limit = 20, status } = req.query;

        const query = { projectId };
        if (status) query.status = status;

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .limit(limit * 1)
            .skip((page - 1) * limit);

        const count = await Notification.countDocuments(query);

        res.json({
            success: true,
            notifications,
            pagination: {
                total: count,
                page: parseInt(page),
                pages: Math.ceil(count / limit),
            },
        });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch notifications',
            error: error.message,
        });
    }
};

/**
 * Track notification click
 */
const trackClick = async (req, res) => {
    try {
        const { notificationId, subscriberId, action } = req.body;

        await notificationService.trackClick(notificationId, subscriberId, action);

        res.json({
            success: true,
            message: 'Click tracked',
        });
    } catch (error) {
        console.error('Error tracking click:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to track click',
            error: error.message,
        });
    }
};

/**
 * Get analytics for a project
 */
const getAnalytics = async (req, res) => {
    try {
        const { projectId } = req.params;
        const { startDate, endDate } = req.query;

        const analytics = await notificationService.getAnalytics(projectId, startDate, endDate);
        const project = await Project.findById(projectId);

        res.json({
            success: true,
            analytics: {
                ...analytics,
                totalSubscribers: project.stats.totalSubscribers,
                totalSent: project.stats.totalSent,
                totalClicked: project.stats.totalClicked,
            },
        });
    } catch (error) {
        console.error('Error fetching analytics:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch analytics',
            error: error.message,
        });
    }
};

/**
 * Get Firebase config for widget
 */
const getFirebaseConfig = async (req, res) => {
    try {
        const apiKey = req.query.apiKey || req.headers['x-api-key'];

        if (!apiKey) {
            return res.status(400).json({
                success: false,
                message: 'API key is required',
            });
        }

        const project = await Project.findOne({ apiKey });

        if (!project) {
            return res.status(404).json({
                success: false,
                message: 'Project not found',
            });
        }

        // Return configuration with fallbacks from environment variables
        res.json({
            apiKey: project.firebaseConfig?.apiKey || process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
            authDomain: project.firebaseConfig?.authDomain || process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
            projectId: project.firebaseConfig?.projectId || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
            storageBucket: project.firebaseConfig?.storageBucket || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
            messagingSenderId: project.firebaseConfig?.messagingSenderId || process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
            appId: project.firebaseConfig?.appId || process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
            vapidKey: project.firebaseConfig?.vapidKey || process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY || '',
        });
    } catch (error) {
        console.error('Error fetching Firebase config:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch Firebase config',
            error: error.message,
        });
    }
};

module.exports = {
    createProject,
    getProjects,
    getProject,
    updateProject,
    subscribe,
    unsubscribe,
    getSubscribers,
    sendNotification,
    getNotifications,
    trackClick,
    getAnalytics,
    getFirebaseConfig,
};
