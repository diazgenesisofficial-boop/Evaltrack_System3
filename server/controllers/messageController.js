/**
 * Message Controller
 * Handles message-related HTTP requests
 */

const messageService = require('../services/messageService');

/**
 * Get contacts based on user role
 * GET /api/messages/contacts
 */
async function getContacts(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;
    const userRole = req.user.role;

    const contacts = await messageService.getContacts(db, userId, userRole);

    // Group contacts by role
    const grouped = contacts.reduce((acc, contact) => {
      if (!acc[contact.role]) {
        acc[contact.role] = [];
      }
      acc[contact.role].push(contact);
      return acc;
    }, {});

    res.json({
      success: true,
      contacts: grouped,
      total: contacts.length
    });

  } catch (error) {
    console.error('[MessageController] Get contacts error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch contacts',
      error: error.message
    });
  }
}

/**
 * Get conversations for current user
 * GET /api/messages/conversations
 */
async function getConversations(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;

    const conversations = await messageService.getConversations(db, userId);

    res.json({
      success: true,
      conversations
    });

  } catch (error) {
    console.error('[MessageController] Get conversations error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch conversations',
      error: error.message
    });
  }
}

/**
 * Get messages with a specific user
 * GET /api/messages/:contactId
 */
async function getMessages(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;
    const contactId = req.params.contactId;
    const limit = parseInt(req.query.limit) || 50;
    const offset = parseInt(req.query.offset) || 0;

    const messages = await messageService.getMessages(db, userId, contactId, limit, offset);

    // Mark messages as read
    await messageService.markAsRead(db, userId, contactId);

    res.json({
      success: true,
      messages,
      pagination: {
        limit,
        offset,
        hasMore: messages.length === limit
      }
    });

  } catch (error) {
    console.error('[MessageController] Get messages error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch messages',
      error: error.message
    });
  }
}

/**
 * Send a message
 * POST /api/messages/send
 */
async function sendMessage(req, res) {
  try {
    const db = req.app.locals.db;
    const senderId = req.user.id;
    const senderRole = req.user.role;
    const senderName = req.user.name;

    const {
      recipient_id,
      recipient_role,
      subject,
      content,
      message_type,
      priority,
      parent_id,
      file_url,
      file_name,
      file_type
    } = req.body;

    if (!recipient_id || (!content && !file_url)) {
      return res.status(400).json({
        success: false,
        message: 'Recipient ID and either content or file are required'
      });
    }

    // Get recipient from database to verify role
    const [recipient] = await new Promise((resolve, reject) => {
      db.query('SELECT id, role, program FROM users WHERE id = ?', [recipient_id], (err, results) => {
        if (err) reject(err);
        else resolve(results || []);
      });
    });

    if (!recipient) {
      return res.status(404).json({
        success: false,
        message: 'Recipient not found'
      });
    }

    const actualRecipientRole = recipient.role;

    // STRICT role-based permission validation
    const canMessage = messageService.canSendMessage(senderRole, actualRecipientRole);
    if (!canMessage) {
      return res.status(403).json({
        success: false,
        message: `You do not have permission to message users with role: ${actualRecipientRole}`,
        allowed_roles: getMessagingPermissions(senderRole)
      });
    }

    const message = await messageService.sendMessage(db, {
      sender_id: senderId,
      sender_role: senderRole,
      sender_name: senderName,
      recipient_id,
      recipient_role: actualRecipientRole,
      subject,
      content,
      message_type: message_type || 'direct',
      priority: priority || 'normal',
      parent_id,
      file_url,
      file_name,
      file_type
    });

    res.json({
      success: true,
      message: 'Message sent successfully',
      data: message
    });

  } catch (error) {
    console.error('[MessageController] Send message error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send message',
      error: error.message
    });
  }
}

/**
 * Get messaging permissions for a role
 * @param {string} role - User role
 * @returns {Array} - Array of allowed recipient roles
 */
function getMessagingPermissions(role) {
  const permissions = {
    'student': ['program_head', 'instructor', 'dean', 'admin'],
    'instructor': ['program_head', 'dean', 'student', 'admin'],
    'program_head': ['dean', 'instructor', 'student', 'admin'],
    'dean': ['program_head', 'instructor', 'student', 'admin'],
    'admin': ['dean', 'program_head', 'instructor', 'student']
  };
  return permissions[role] || [];
}

/**
 * Send broadcast message
 * POST /api/messages/broadcast
 */
async function sendBroadcast(req, res) {
  try {
    const db = req.app.locals.db;
    const senderId = req.user.id;
    const senderRole = req.user.role;
    const senderName = req.user.name;

    const { recipients, subject, content, priority } = req.body;

    if (!recipients || !Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Recipients array is required'
      });
    }

    if (!content) {
      return res.status(400).json({
        success: false,
        message: 'Content is required'
      });
    }

    // Only admin and dean can broadcast
    if (!['admin', 'dean', 'program_head'].includes(senderRole)) {
      return res.status(403).json({
        success: false,
        message: 'Only administrators can send broadcast messages'
      });
    }

    const messages = await messageService.sendBroadcast(db, {
      sender_id: senderId,
      sender_role: senderRole,
      sender_name: senderName,
      subject,
      content,
      priority: priority || 'normal'
    }, recipients);

    res.json({
      success: true,
      message: `Broadcast sent to ${messages.length} recipients`,
      data: { sent_count: messages.length }
    });

  } catch (error) {
    console.error('[MessageController] Send broadcast error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to send broadcast',
      error: error.message
    });
  }
}

/**
 * Mark messages as read
 * PUT /api/messages/:userId/read
 */
async function markAsRead(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;
    const senderId = req.params.userId;

    await messageService.markAsRead(db, userId, senderId);

    res.json({
      success: true,
      message: 'Messages marked as read'
    });

  } catch (error) {
    console.error('[MessageController] Mark as read error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to mark messages as read',
      error: error.message
    });
  }
}

/**
 * Get unread message count
 * GET /api/messages/unread-count
 */
async function getUnreadCount(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;

    const count = await messageService.getUnreadCount(db, userId);

    res.json({
      success: true,
      count
    });

  } catch (error) {
    console.error('[MessageController] Get unread count error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to get unread count',
      error: error.message
    });
  }
}

/**
 * Update user presence
 * POST /api/messages/presence
 */
async function updatePresence(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;
    const { status } = req.body;

    if (!status || !['online', 'away', 'offline'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Valid status is required (online, away, offline)'
      });
    }

    await messageService.updatePresence(db, userId, status);

    res.json({
      success: true,
      message: 'Presence updated'
    });

  } catch (error) {
    console.error('[MessageController] Update presence error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to update presence',
      error: error.message
    });
  }
}

/**
 * Get notifications
 * GET /api/messages/notifications
 */
async function getNotifications(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;
    const unreadOnly = req.query.unread === 'true';

    const notifications = await messageService.getNotifications(db, userId, unreadOnly);

    res.json({
      success: true,
      notifications
    });

  } catch (error) {
    console.error('[MessageController] Get notifications error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch notifications',
      error: error.message
    });
  }
}

/**
 * Mark notification as read
 * PUT /api/messages/notifications/:id/read
 */
async function markNotificationAsRead(req, res) {
  try {
    const db = req.app.locals.db;
    const notificationId = req.params.id;

    await messageService.markNotificationAsRead(db, notificationId);

    res.json({
      success: true,
      message: 'Notification marked as read'
    });

  } catch (error) {
    console.error('[MessageController] Mark notification as read error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to mark notification as read',
      error: error.message
    });
  }
}



/**
 * Get message analytics
 * GET /api/messages/analytics
 */
async function getAnalytics(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;

    // Get message counts
    const [sentResult] = await db.promise().query(
      'SELECT COUNT(*) as count FROM messages WHERE sender_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)',
      [userId]
    );

    const [receivedResult] = await db.promise().query(
      'SELECT COUNT(*) as count FROM messages WHERE recipient_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)',
      [userId]
    );

    const [unreadResult] = await db.promise().query(
      'SELECT COUNT(*) as count FROM messages WHERE recipient_id = ? AND read_at IS NULL',
      [userId]
    );

    const [readResult] = await db.promise().query(
      'SELECT COUNT(*) as count FROM messages WHERE recipient_id = ? AND read_at IS NOT NULL AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)',
      [userId]
    );

    const [conversationsResult] = await db.promise().query(
      `SELECT COUNT(DISTINCT 
        CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END
      ) as count FROM messages 
      WHERE sender_id = ? OR recipient_id = ?`,
      [userId, userId, userId]
    );

    const [broadcastsResult] = await db.promise().query(
      'SELECT COUNT(*) as count FROM broadcasts WHERE sender_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)',
      [userId]
    );

    // Calculate read rate
    const totalReceived = receivedResult[0].count + readResult[0].count;
    const readRate = totalReceived > 0 ? Math.round((readResult[0].count / totalReceived) * 100) : 0;

    // Get online users count (users active in last 5 minutes)
    const [onlineResult] = await db.promise().query(
      'SELECT COUNT(DISTINCT user_id) as count FROM user_presence WHERE status = "online" AND updated_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)'
    );

    // Calculate trends (compare with previous week)
    const [sentPrevResult] = await db.promise().query(
      'SELECT COUNT(*) as count FROM messages WHERE sender_id = ? AND created_at BETWEEN DATE_SUB(NOW(), INTERVAL 14 DAY) AND DATE_SUB(NOW(), INTERVAL 7 DAY)',
      [userId]
    );

    const [receivedPrevResult] = await db.promise().query(
      'SELECT COUNT(*) as count FROM messages WHERE recipient_id = ? AND created_at BETWEEN DATE_SUB(NOW(), INTERVAL 14 DAY) AND DATE_SUB(NOW(), INTERVAL 7 DAY)',
      [userId]
    );

    const sentTrend = sentPrevResult[0].count > 0
      ? Math.round(((sentResult[0].count - sentPrevResult[0].count) / sentPrevResult[0].count) * 100)
      : 0;

    const receivedTrend = receivedPrevResult[0].count > 0
      ? Math.round(((receivedResult[0].count - receivedPrevResult[0].count) / receivedPrevResult[0].count) * 100)
      : 0;

    res.json({
      success: true,
      stats: {
        sent: sentResult[0].count,
        received: receivedResult[0].count,
        unread: unreadResult[0].count,
        readRate: readRate,
        activeConversations: conversationsResult[0].count,
        broadcasts: broadcastsResult[0].count,
        onlineNow: onlineResult[0].count,
        avgResponseTime: '--', // Would require more complex calculation
        sentTrend: sentTrend,
        receivedTrend: receivedTrend
      }
    });

  } catch (error) {
    console.error('[MessageController] Get analytics error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to fetch analytics',
      error: error.message
    });
  }
}

/**
 * Edit a message
 * PUT /api/messages/:messageId/edit
 * Students can edit within 5 minutes, others can edit anytime
 */
async function editMessage(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;
    const userRole = req.user.role;
    const messageId = req.params.messageId;
    const { content } = req.body;

    if (!content || content.trim() === '') {
      return res.status(400).json({
        success: false,
        message: 'Message content cannot be empty'
      });
    }

    // Get the message
    const message = await new Promise((resolve, reject) => {
      db.query('SELECT * FROM messages WHERE id = ?', [messageId], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || null);
      });
    });

    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    // Check if user owns the message
    if (message.sender_id !== userId) {
      return res.status(403).json({
        success: false,
        message: 'You can only edit your own messages'
      });
    }

    // Check time limit for students (5 minutes)
    if (userRole === 'student') {
      const messageTime = new Date(message.created_at).getTime();
      const currentTime = Date.now();
      const minutesDiff = (currentTime - messageTime) / (1000 * 60);

      if (minutesDiff > 5) {
        return res.status(403).json({
          success: false,
          message: 'Students can only edit messages within 5 minutes of sending'
        });
      }
    }

    // Update message
    await new Promise((resolve, reject) => {
      db.query(
        'UPDATE messages SET content = ?, is_edited = TRUE, edited_at = NOW() WHERE id = ?',
        [content, messageId],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });

    console.log('✏️ Message edited:', messageId, 'by', userId);

    // Emit WebSocket event if available
    if (global.socketIO) {
      global.socketIO.to(`user:${message.recipient_id}`).emit('message:edited', {
        messageId,
        content,
        editedAt: new Date().toISOString()
      });
    }

    res.json({
      success: true,
      message: 'Message edited successfully',
      message: {
        id: messageId,
        content,
        is_edited: true,
        edited_at: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('[MessageController] Edit message error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to edit message',
      error: error.message
    });
  }
}

/**
 * Delete a message
 * DELETE /api/messages/:messageId
 * Students can delete within 5 minutes, Dean can delete any, others can delete own
 */
async function deleteMessage(req, res) {
  try {
    const db = req.app.locals.db;
    const userId = req.user.id;
    const userRole = req.user.role;
    const messageId = req.params.messageId;

    // Get the message
    const message = await new Promise((resolve, reject) => {
      db.query('SELECT * FROM messages WHERE id = ?', [messageId], (err, results) => {
        if (err) reject(err);
        else resolve(results[0] || null);
      });
    });

    if (!message) {
      return res.status(404).json({
        success: false,
        message: 'Message not found'
      });
    }

    // Permission checks
    const isOwner = message.sender_id === userId;
    const isDean = userRole === 'dean' || userRole === 'admin';

    if (!isOwner && !isDean) {
      return res.status(403).json({
        success: false,
        message: 'You can only delete your own messages'
      });
    }

    // Time limit for students (5 minutes)
    if (userRole === 'student' && isOwner) {
      const messageTime = new Date(message.created_at).getTime();
      const currentTime = Date.now();
      const minutesDiff = (currentTime - messageTime) / (1000 * 60);

      if (minutesDiff > 5) {
        return res.status(403).json({
          success: false,
          message: 'Students can only delete messages within 5 minutes of sending'
        });
      }
    }

    // Soft delete (mark as deleted)
    await new Promise((resolve, reject) => {
      db.query(
        'UPDATE messages SET is_deleted = TRUE, deleted_at = NOW() WHERE id = ?',
        [messageId],
        (err) => {
          if (err) reject(err);
          else resolve();
        }
      );
    });

    console.log('🗑️ Message deleted:', messageId, 'by', userId);

    // Emit WebSocket event if available
    if (global.socketIO) {
      global.socketIO.to(`user:${message.recipient_id}`).emit('message:deleted', {
        messageId,
        deletedAt: new Date().toISOString()
      });
    }

    res.json({
      success: true,
      message: 'Message deleted successfully'
    });

  } catch (error) {
    console.error('[MessageController] Delete message error:', error);
    res.status(500).json({
      success: false,
      message: 'Failed to delete message',
      error: error.message
    });
  }
}

module.exports = {
  getContacts,
  getConversations,
  getMessages,
  sendMessage,
  sendBroadcast,
  markAsRead,
  getUnreadCount,
  updatePresence,
  getNotifications,
  markNotificationAsRead,
  getAnalytics,
  getMessagingPermissions,
  editMessage,
  deleteMessage
};
