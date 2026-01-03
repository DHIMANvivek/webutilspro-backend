const { getMessaging } = require('../config/firebase-admin');
const { Subscriber, Notification, AnalyticsEvent, Project } = require('../models/notification.model');

class NotificationService {
    /**
     * Send a notification to multiple subscribers
     */
    async sendNotification(notificationId) {
        try {
            const notification = await Notification.findById(notificationId).populate('projectId');
            if (!notification) {
                throw new Error('Notification not found');
            }

            // Update status to sending
            notification.status = 'sending';
            await notification.save();

            // Get target subscribers based on targeting rules
            const subscribers = await this.getTargetSubscribers(notification);

            if (subscribers.length === 0) {
                notification.status = 'sent';
                notification.sentAt = new Date();
                await notification.save();
                return { success: true, count: 0, message: 'No subscribers to send to' };
            }

            // Prepare FCM message
            const message = {
                notification: {
                    title: notification.title,
                    body: notification.body,
                },
                data: {
                    notificationId: notificationId.toString(),
                    projectId: notification.projectId._id.toString(),
                    url: notification.url || '',
                },
            };

            // Add optional fields
            if (notification.icon) message.notification.icon = notification.icon;
            if (notification.image) message.notification.image = notification.image;

            // Web-specific options
            message.webpush = {
                fcmOptions: {
                    link: notification.url || notification.projectId.settings?.defaultIcon,
                },
            };

            if (notification.projectId.settings?.defaultIcon) {
                message.webpush.notification = {
                    icon: notification.projectId.settings.defaultIcon,
                };
            }

            // Send in batches (FCM allows max 500 at a time)
            const batchSize = 500;
            let sentCount = 0;
            let failedCount = 0;
            const messaging = getMessaging();

            if (!messaging) {
                throw new Error('Firebase Messaging not initialized');
            }

            for (let i = 0; i < subscribers.length; i += batchSize) {
                const batch = subscribers.slice(i, i + batchSize);
                const tokens = batch.map(sub => sub.token);

                try {
                    const response = await messaging.sendEachForMulticast({
                        tokens,
                        ...message,
                    });

                    sentCount += response.successCount;
                    failedCount += response.failureCount;

                    // Log analytics events
                    const analyticsPromises = [];
                    const deletePromises = [];

                    response.responses.forEach((resp, index) => {
                        if (resp.success) {
                            analyticsPromises.push(
                                AnalyticsEvent.create({
                                    projectId: notification.projectId._id,
                                    notificationId: notification._id,
                                    subscriberId: batch[index]._id,
                                    eventType: 'sent',
                                })
                            );
                        } else {
                            analyticsPromises.push(
                                AnalyticsEvent.create({
                                    projectId: notification.projectId._id,
                                    notificationId: notification._id,
                                    subscriberId: batch[index]._id,
                                    eventType: 'failed',
                                    metadata: {
                                        errorMessage: resp.error?.message,
                                    },
                                })
                            );

                            // Remove invalid tokens
                            if (resp.error?.code === 'messaging/invalid-registration-token' ||
                                resp.error?.code === 'messaging/registration-token-not-registered') {
                                deletePromises.push(Subscriber.findByIdAndDelete(batch[index]._id));
                            }
                        }
                    });

                    await Promise.all([...analyticsPromises, ...deletePromises]);
                } catch (error) {
                    console.error('Error sending batch:', error);
                    failedCount += batch.length;
                }
            }

            // Update notification stats
            notification.stats.targetCount = subscribers.length;
            notification.stats.sentCount = sentCount;
            notification.stats.failedCount = failedCount;
            notification.status = 'sent';
            notification.sentAt = new Date();
            await notification.save();

            // Update project stats
            await Project.findByIdAndUpdate(notification.projectId._id, {
                $inc: { 'stats.totalSent': sentCount },
            });

            return {
                success: true,
                sentCount,
                failedCount,
                totalTargeted: subscribers.length,
            };
        } catch (error) {
            console.error('Error in sendNotification:', error);

            // Update notification status to failed
            if (notificationId) {
                await Notification.findByIdAndUpdate(notificationId, {
                    status: 'failed',
                });
            }

            throw error;
        }
    }

    /**
     * Get target subscribers based on notification targeting rules
     */
    async getTargetSubscribers(notification) {
        const query = {
            projectId: notification.projectId._id,
            'preferences.enabled': true,
        };

        switch (notification.targeting.type) {
            case 'all':
                // Send to all active subscribers
                break;

            case 'url':
                // Send to subscribers from specific URL
                if (notification.targeting.filters.url) {
                    query['metadata.subscribedUrl'] = notification.targeting.filters.url;
                }
                break;

            case 'tags':
                // Send to subscribers with specific tags
                if (notification.targeting.filters.tags?.length > 0) {
                    query['metadata.tags'] = { $in: notification.targeting.filters.tags };
                }
                break;

            case 'tokens':
                // Send to specific tokens
                if (notification.targeting.filters.tokens?.length > 0) {
                    query.token = { $in: notification.targeting.filters.tokens };
                }
                break;
        }

        return await Subscriber.find(query);
    }

    /**
     * Track notification click
     */
    async trackClick(notificationId, subscriberId, actionClicked = null) {
        try {
            const notification = await Notification.findById(notificationId);
            if (!notification) return;

            // Create analytics event
            await AnalyticsEvent.create({
                projectId: notification.projectId,
                notificationId,
                subscriberId: subscriberId || null,
                eventType: 'clicked',
                metadata: {
                    actionClicked,
                    clickedUrl: notification.url,
                },
            });

            // Update notification stats
            await Notification.findByIdAndUpdate(notificationId, {
                $inc: { 'stats.clickedCount': 1 },
            });

            // Update project stats
            await Project.findByIdAndUpdate(notification.projectId, {
                $inc: { 'stats.totalClicked': 1 },
            });
        } catch (error) {
            console.error('Error tracking click:', error);
        }
    }

    /**
     * Get analytics for a project
     */
    async getAnalytics(projectId, startDate, endDate) {
        const matchStage = {
            projectId: projectId,
        };

        if (startDate || endDate) {
            matchStage.timestamp = {};
            if (startDate) matchStage.timestamp.$gte = new Date(startDate);
            if (endDate) matchStage.timestamp.$lte = new Date(endDate);
        }

        const analytics = await AnalyticsEvent.aggregate([
            { $match: matchStage },
            {
                $group: {
                    _id: '$eventType',
                    count: { $sum: 1 },
                },
            },
        ]);

        const result = {
            sent: 0,
            delivered: 0,
            clicked: 0,
            failed: 0,
        };

        analytics.forEach(item => {
            result[item._id] = item.count;
        });

        // Calculate rates
        if (result.sent > 0) {
            result.deliveryRate = ((result.delivered / result.sent) * 100).toFixed(2);
            result.clickRate = ((result.clicked / result.sent) * 100).toFixed(2);
        }

        return result;
    }

    /**
     * Schedule a notification for later
     */
    async scheduleNotification(notificationId, scheduleTime) {
        await Notification.findByIdAndUpdate(notificationId, {
            status: 'scheduled',
            scheduledFor: new Date(scheduleTime),
        });
    }

    /**
     * Process scheduled notifications (should be called by a cron job)
     */
    async processScheduledNotifications() {
        const now = new Date();
        const scheduledNotifications = await Notification.find({
            status: 'scheduled',
            scheduledFor: { $lte: now },
        });

        const results = [];
        for (const notification of scheduledNotifications) {
            try {
                const result = await this.sendNotification(notification._id);
                results.push({ notificationId: notification._id, result });
            } catch (error) {
                console.error(`Failed to send scheduled notification ${notification._id}:`, error);
                results.push({ notificationId: notification._id, error: error.message });
            }
        }

        return results;
    }
}

module.exports = new NotificationService();
