/**
 * Notification Controller
 * Handles notification-related HTTP requests
 */
const NotificationService = require('../services/notificationService');

class NotificationController {
  constructor(db) {
    this.db = db;
    this.notificationService = new NotificationService(db);
  }

  /**
   * Get notifications for current user
   */
  async getNotifications(req, res) {
    try {
      const userId = req.user.id;
      const { limit = 50, offset = 0, unreadOnly = false, types } = req.query;

      const options = {
        limit: parseInt(limit),
        offset: parseInt(offset),
        unreadOnly: unreadOnly === 'true',
        types: types ? types.split(',') : []
      };

      const notifications = await this.notificationService.getNotifications(userId, options);
      const unreadCount = await this.notificationService.getUnreadCount(userId);

      res.json({
        success: true,
        notifications,
        unread_count: unreadCount
      });
    } catch (err) {
      console.error('Error getting notifications:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to get notifications'
      });
    }
  }

  /**
   * Get unread notification count
   */
  async getUnreadCount(req, res) {
    try {
      const userId = req.user.id;
      const count = await this.notificationService.getUnreadCount(userId);

      res.json({
        success: true,
        count
      });
    } catch (err) {
      console.error('Error getting unread count:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to get unread count'
      });
    }
  }

  /**
   * Mark notification as read
   */
  async markAsRead(req, res) {
    try {
      const userId = req.user.id;
      const notificationId = parseInt(req.params.id);

      const success = await this.notificationService.markAsRead(notificationId, userId);

      if (success) {
        res.json({
          success: true,
          message: 'Notification marked as read'
        });
      } else {
        res.status(404).json({
          success: false,
          message: 'Notification not found'
        });
      }
    } catch (err) {
      console.error('Error marking notification as read:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to mark notification as read'
      });
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(req, res) {
    try {
      const userId = req.user.id;
      const count = await this.notificationService.markAllAsRead(userId);

      res.json({
        success: true,
        message: `${count} notifications marked as read`,
        count
      });
    } catch (err) {
      console.error('Error marking all notifications as read:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to mark notifications as read'
      });
    }
  }

  /**
   * Get notification settings
   */
  async getSettings(req, res) {
    try {
      const userId = req.user.id;

      const query = 'SELECT * FROM user_notification_settings WHERE user_id = ?';
      this.db.query(query, [userId], (err, results) => {
        if (err) {
          console.error('Error getting notification settings:', err);
          return res.status(500).json({
            success: false,
            message: 'Failed to get notification settings'
          });
        }

        if (results.length === 0) {
          // Return default settings
          return res.json({
            success: true,
            settings: {
              email_notifications: true,
              push_notifications: true,
              message_notifications: true,
              academic_alerts: true,
              enrollment_notifications: true,
              system_announcements: true,
              digest_mode: false,
              digest_frequency: 'daily',
              quiet_hours_start: null,
              quiet_hours_end: null
            }
          });
        }

        res.json({
          success: true,
          settings: results[0]
        });
      });
    } catch (err) {
      console.error('Error getting notification settings:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to get notification settings'
      });
    }
  }

  /**
   * Update notification settings
   */
  async updateSettings(req, res) {
    try {
      const userId = req.user.id;
      const settings = req.body;

      const query = `
        INSERT INTO user_notification_settings 
        (user_id, email_notifications, push_notifications, message_notifications, 
         academic_alerts, enrollment_notifications, system_announcements, 
         digest_mode, digest_frequency, quiet_hours_start, quiet_hours_end)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
        email_notifications = VALUES(email_notifications),
        push_notifications = VALUES(push_notifications),
        message_notifications = VALUES(message_notifications),
        academic_alerts = VALUES(academic_alerts),
        enrollment_notifications = VALUES(enrollment_notifications),
        system_announcements = VALUES(system_announcements),
        digest_mode = VALUES(digest_mode),
        digest_frequency = VALUES(digest_frequency),
        quiet_hours_start = VALUES(quiet_hours_start),
        quiet_hours_end = VALUES(quiet_hours_end),
        updated_at = CURRENT_TIMESTAMP
      `;

      const params = [
        userId,
        settings.email_notifications ?? true,
        settings.push_notifications ?? true,
        settings.message_notifications ?? true,
        settings.academic_alerts ?? true,
        settings.enrollment_notifications ?? true,
        settings.system_announcements ?? true,
        settings.digest_mode ?? false,
        settings.digest_frequency || 'daily',
        settings.quiet_hours_start || null,
        settings.quiet_hours_end || null
      ];

      this.db.query(query, params, (err) => {
        if (err) {
          console.error('Error updating notification settings:', err);
          return res.status(500).json({
            success: false,
            message: 'Failed to update notification settings'
          });
        }

        res.json({
          success: true,
          message: 'Notification settings updated'
        });
      });
    } catch (err) {
      console.error('Error updating notification settings:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to update notification settings'
      });
    }
  }

  /**
   * Create notification (admin only)
   */
  async createNotification(req, res) {
    try {
      // Only admin can create notifications
      if (req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized'
        });
      }

      const { user_id, type, title, content, priority = 'normal' } = req.body;

      const notification = await this.notificationService.createNotification({
        user_id,
        type,
        title,
        content,
        priority
      });

      res.json({
        success: true,
        notification
      });
    } catch (err) {
      console.error('Error creating notification:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to create notification'
      });
    }
  }

  /**
   * Send bulk notification (admin only)
   */
  async sendBulkNotification(req, res) {
    try {
      // Only admin can send bulk notifications
      if (req.user.role !== 'admin') {
        return res.status(403).json({
          success: false,
          message: 'Unauthorized'
        });
      }

      const { user_ids, type, title, content, priority = 'normal' } = req.body;

      const notifications = await this.notificationService.sendSystemAnnouncement(
        user_ids,
        { title, content, priority }
      );

      res.json({
        success: true,
        message: `Notification sent to ${notifications.length} users`,
        count: notifications.length
      });
    } catch (err) {
      console.error('Error sending bulk notification:', err);
      res.status(500).json({
        success: false,
        message: 'Failed to send bulk notification'
      });
    }
  }
}

module.exports = NotificationController;
