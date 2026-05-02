/**
 * Notification Routes
 * API endpoints for notification management
 */
const express = require('express');
const NotificationController = require('../controllers/notificationController');
const { verifyToken } = require('../middleware/auth');

function createNotificationRouter(db) {
  const router = express.Router();
  const controller = new NotificationController(db);

  // Get notifications for current user
  router.get('/', verifyToken, (req, res) => controller.getNotifications(req, res));

  // Get unread count
  router.get('/unread-count', verifyToken, (req, res) => controller.getUnreadCount(req, res));

  // Get notification settings
  router.get('/settings', verifyToken, (req, res) => controller.getSettings(req, res));

  // Update notification settings
  router.put('/settings', verifyToken, (req, res) => controller.updateSettings(req, res));

  // Mark notification as read
  router.put('/:id/read', verifyToken, (req, res) => controller.markAsRead(req, res));

  // Mark all notifications as read
  router.put('/read-all', verifyToken, (req, res) => controller.markAllAsRead(req, res));

  // Create notification (admin only)
  router.post('/', verifyToken, (req, res) => controller.createNotification(req, res));

  // Send bulk notification (admin only)
  router.post('/bulk', verifyToken, (req, res) => controller.sendBulkNotification(req, res));

  return router;
}

module.exports = createNotificationRouter;
