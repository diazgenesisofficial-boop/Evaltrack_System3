/**
 * Notification Service
 * Handles multi-channel notifications (in-app, email, browser push)
 */
const messageService = require('./messageService');

class NotificationService {
  constructor(db) {
    this.db = db;
  }

  /**
   * Create a notification
   * @param {Object} notification - Notification data
   * @returns {Promise<Object>} Created notification
   */
  async createNotification(notification) {
    const { user_id, type, title, content, reference_id, priority = 'normal', channels = ['in_app'] } = notification;

    return new Promise((resolve, reject) => {
      const query = `
        INSERT INTO notifications (user_id, type, title, content, reference_id, priority, channels)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `;

      this.db.query(query, [
        user_id,
        type,
        title,
        content,
        reference_id,
        priority,
        JSON.stringify(channels)
      ], (err, result) => {
        if (err) {
          reject(err);
        } else {
          const createdNotification = {
            id: result.insertId,
            user_id,
            type,
            title,
            content,
            reference_id,
            priority,
            channels,
            is_read: false,
            created_at: new Date()
          };

          // Emit real-time notification if Socket.io is available
          this.emitNotification(user_id, createdNotification);

          resolve(createdNotification);
        }
      });
    });
  }

  /**
   * Emit notification via Socket.io
   * @param {string} userId - Target user ID
   * @param {Object} notification - Notification data
   */
  emitNotification(userId, notification) {
    try {
      const { getIO } = require('../socket');
      const io = getIO();
      
      io.to(`user:${userId}`).emit('notification:new', notification);
    } catch (err) {
      // Socket.io might not be initialized yet
      console.log('Socket.io not available for notification emission');
    }
  }

  /**
   * Get notifications for a user
   * @param {string} userId - User ID
   * @param {Object} options - Query options
   * @returns {Promise<Array>} Notifications
   */
  async getNotifications(userId, options = {}) {
    const { limit = 50, offset = 0, unreadOnly = false, types = [] } = options;

    return new Promise((resolve, reject) => {
      let query = `
        SELECT * FROM notifications 
        WHERE user_id = ?
        ${unreadOnly ? 'AND is_read = FALSE' : ''}
        ${types.length > 0 ? `AND type IN (${types.map(() => '?').join(',')})` : ''}
        ORDER BY 
          CASE priority 
            WHEN 'urgent' THEN 1 
            WHEN 'high' THEN 2 
            WHEN 'normal' THEN 3 
            ELSE 4 
          END,
          created_at DESC
        LIMIT ? OFFSET ?
      `;

      const params = [userId];
      if (types.length > 0) params.push(...types);
      params.push(limit, offset);

      this.db.query(query, params, (err, results) => {
        if (err) {
          reject(err);
        } else {
          // Parse channels JSON
          const notifications = results.map(n => ({
            ...n,
            channels: n.channels ? JSON.parse(n.channels) : ['in_app']
          }));
          resolve(notifications);
        }
      });
    });
  }

  /**
   * Get unread notification count
   * @param {string} userId - User ID
   * @returns {Promise<number>} Unread count
   */
  async getUnreadCount(userId) {
    return new Promise((resolve, reject) => {
      const query = `
        SELECT COUNT(*) as count 
        FROM notifications 
        WHERE user_id = ? AND is_read = FALSE
      `;

      this.db.query(query, [userId], (err, results) => {
        if (err) {
          reject(err);
        } else {
          resolve(results[0]?.count || 0);
        }
      });
    });
  }

  /**
   * Mark notification as read
   * @param {number} notificationId - Notification ID
   * @param {string} userId - User ID (for verification)
   * @returns {Promise<void>}
   */
  async markAsRead(notificationId, userId) {
    return new Promise((resolve, reject) => {
      const query = `
        UPDATE notifications 
        SET is_read = TRUE, read_at = NOW() 
        WHERE id = ? AND user_id = ?
      `;

      this.db.query(query, [notificationId, userId], (err, result) => {
        if (err) {
          reject(err);
        } else {
          resolve(result.affectedRows > 0);
        }
      });
    });
  }

  /**
   * Mark all notifications as read
   * @param {string} userId - User ID
   * @returns {Promise<number>} Number of notifications marked as read
   */
  async markAllAsRead(userId) {
    return new Promise((resolve, reject) => {
      const query = `
        UPDATE notifications 
        SET is_read = TRUE, read_at = NOW() 
        WHERE user_id = ? AND is_read = FALSE
      `;

      this.db.query(query, [userId], (err, result) => {
        if (err) {
          reject(err);
        } else {
          resolve(result.affectedRows);
        }
      });
    });
  }

  /**
   * Delete old notifications
   * @param {number} daysToKeep - Number of days to keep notifications
   * @returns {Promise<number>} Number of deleted notifications
   */
  async cleanupOldNotifications(daysToKeep = 90) {
    return new Promise((resolve, reject) => {
      const query = `
        DELETE FROM notifications 
        WHERE created_at < DATE_SUB(NOW(), INTERVAL ? DAY)
        AND is_read = TRUE
      `;

      this.db.query(query, [daysToKeep], (err, result) => {
        if (err) {
          reject(err);
        } else {
          console.log(`Cleaned up ${result.affectedRows} old notifications`);
          resolve(result.affectedRows);
        }
      });
    });
  }

  /**
   * Send academic alert notification
   * @param {string} studentId - Student user ID
   * @param {Object} alertData - Alert details
   */
  async sendAcademicAlert(studentId, alertData) {
    const { type, severity, message, details } = alertData;
    
    return this.createNotification({
      user_id: studentId,
      type: 'academic_alert',
      title: `Academic Alert: ${type}`,
      content: message,
      reference_id: details?.reference_id || null,
      priority: severity === 'critical' ? 'urgent' : severity === 'high' ? 'high' : 'normal',
      channels: ['in_app', 'email']
    });
  }

  /**
   * Send grade update notification
   * @param {string} studentId - Student user ID
   * @param {Object} gradeData - Grade details
   */
  async sendGradeUpdateNotification(studentId, gradeData) {
    const { subject, grade, status } = gradeData;
    
    return this.createNotification({
      user_id: studentId,
      type: 'grade_update',
      title: `Grade Updated: ${subject}`,
      content: `Your grade for ${subject} has been updated to ${grade} (${status})`,
      priority: status === 'Failed' ? 'high' : 'normal',
      channels: ['in_app']
    });
  }

  /**
   * Send enrollment notification
   * @param {string} studentId - Student user ID
   * @param {Object} enrollmentData - Enrollment details
   */
  async sendEnrollmentNotification(studentId, enrollmentData) {
    const { action, semester, subjects } = enrollmentData;
    
    return this.createNotification({
      user_id: studentId,
      type: 'enrollment',
      title: `Enrollment ${action}`,
      content: `Your enrollment for ${semester} has been ${action.toLowerCase()}. ${subjects} subject(s) enrolled.`,
      priority: 'normal',
      channels: ['in_app']
    });
  }

  /**
   * Send system announcement
   * @param {Array} userIds - Array of user IDs
   * @param {Object} announcement - Announcement data
   */
  async sendSystemAnnouncement(userIds, announcement) {
    const { title, content, priority = 'normal' } = announcement;
    
    const notifications = [];
    for (const userId of userIds) {
      try {
        const notification = await this.createNotification({
          user_id: userId,
          type: 'system_announcement',
          title: title,
          content: content,
          priority: priority,
          channels: ['in_app', 'email']
        });
        notifications.push(notification);
      } catch (err) {
        console.error(`Failed to send announcement to ${userId}:`, err);
      }
    }
    
    return notifications;
  }
}

module.exports = NotificationService;
