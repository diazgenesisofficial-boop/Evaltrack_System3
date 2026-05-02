/**
 * Message Service
 * Handles messaging operations, contact management, and notifications
 * Implements STRICT role-based messaging permissions
 */

/**
 * Validate if sender can message recipient based on role hierarchy
 * @param {string} senderRole - Sender's role
 * @param {string} recipientRole - Recipient's role
 * @returns {boolean} - Whether messaging is allowed
 */
function canSendMessage(senderRole, recipientRole) {
  const permissions = {
    'student': ['program_head', 'instructor', 'dean', 'admin'],
    'instructor': ['program_head', 'dean', 'student', 'instructor', 'admin'],
    'program_head': ['dean', 'instructor', 'student', 'program_head', 'admin'],
    'dean': ['program_head', 'instructor', 'student', 'admin', 'dean'],
    'admin': ['dean', 'program_head', 'instructor', 'student', 'admin']
  };

  return permissions[senderRole]?.includes(recipientRole) || false;
}

/**
 * Get contacts based on user role (ENHANCED with strict permissions)
 * @param {Object} db - Database connection
 * @param {string} userId - Current user ID
 * @param {string} userRole - Current user role
 * @returns {Promise<Array>} - List of contacts
 */
async function getContacts(db, userId, userRole) {
  return new Promise((resolve, reject) => {
    let query = '';
    let params = [];

    // STRICT role-based contact rules
    switch (userRole) {
      case 'admin':
        // Admin can message everyone
        query = `
          SELECT u.id, u.name, u.email, u.role, u.program,
                 COALESCE(p.status, 'offline') as status,
                 COALESCE(p.last_seen, u.created_at) as last_seen
          FROM users u
          LEFT JOIN user_presence p ON u.id = p.user_id
          WHERE u.id != ? AND u.status = 'Active'
          ORDER BY FIELD(u.role, 'admin', 'dean', 'program_head', 'instructor', 'student'), u.name
        `;
        params = [userId];
        break;

      case 'dean':
        // Dean can message Program Heads, Instructors, Students, Admin, and other Deans
        query = `
          SELECT u.id, u.name, u.email, u.role, u.program,
                 COALESCE(p.status, 'offline') as status,
                 COALESCE(p.last_seen, u.created_at) as last_seen
          FROM users u
          LEFT JOIN user_presence p ON u.id = p.user_id
          WHERE u.id != ? 
            AND u.role IN ('admin', 'dean', 'program_head', 'instructor', 'student')
            AND u.status = 'Active'
          ORDER BY FIELD(u.role, 'admin', 'dean', 'program_head', 'instructor', 'student'), u.name
        `;
        params = [userId];
        break;

      case 'program_head':
        // Program Head can message: Dean, other Program Heads, Instructors, and Students in their program
        query = `
          SELECT u.id, u.name, u.email, u.role, u.program,
                 COALESCE(p.status, 'offline') as status,
                 COALESCE(p.last_seen, u.created_at) as last_seen
          FROM users u
          LEFT JOIN user_presence p ON u.id = p.user_id
          WHERE u.id != ? 
            AND (
              u.role IN ('dean', 'program_head', 'instructor')
              OR (u.role = 'student' AND u.program = (SELECT program FROM users WHERE id = ?))
            )
            AND u.status = 'Active'
          ORDER BY FIELD(u.role, 'dean', 'program_head', 'instructor', 'student'), u.name
        `;
        params = [userId, userId];
        break;

      case 'instructor':
        // Instructor can message: Program Head, Dean, Students, and other Instructors
        query = `
          SELECT u.id, u.name, u.email, u.role, u.program,
                 COALESCE(p.status, 'offline') as status,
                 COALESCE(p.last_seen, u.created_at) as last_seen
          FROM users u
          LEFT JOIN user_presence p ON u.id = p.user_id
          WHERE u.id != ? 
            AND u.role IN ('dean', 'program_head', 'instructor', 'student')
            AND u.status = 'Active'
          ORDER BY FIELD(u.role, 'dean', 'program_head', 'instructor', 'student'), u.name
        `;
        params = [userId];
        break;

      case 'student':
        // Student can message: Program Head (their own), Instructors, Dean, and Admin
        query = `
          SELECT u.id, u.name, u.email, u.role, u.program,
                 COALESCE(p.status, 'offline') as status,
                 COALESCE(p.last_seen, u.created_at) as last_seen
          FROM users u
          LEFT JOIN user_presence p ON u.id = p.user_id
          WHERE u.id != ? 
            AND (
              u.role IN ('admin', 'dean', 'instructor')
              OR (u.role = 'program_head' AND u.program = (SELECT program FROM users WHERE id = ?))
            )
            AND u.status = 'Active'
          ORDER BY FIELD(u.role, 'admin', 'dean', 'program_head', 'instructor'), u.name
        `;
        params = [userId, userId];
        break;

      default:
        resolve([]);
        return;
    }

    db.query(query, params, (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results || []);
      }
    });
  });
}

/**
 * Get conversations for a user
 * @param {Object} db - Database connection
 * @param {string} userId - User ID
 * @returns {Promise<Array>} - List of conversations
 */
async function getConversations(db, userId) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT 
        u.id as contact_id,
        u.name as contact_name,
        u.role as contact_role,
        COALESCE(p.status, 'offline') as contact_status,
        m.content as last_message,
        m.created_at as last_message_time,
        m.sender_id as last_sender_id,
        (SELECT COUNT(*) FROM messages 
         WHERE sender_id = u.id AND recipient_id = ? AND is_read = FALSE) as unread_count
      FROM users u
      LEFT JOIN user_presence p ON u.id = p.user_id
      INNER JOIN (
        SELECT 
          CASE WHEN sender_id = ? THEN recipient_id ELSE sender_id END as contact_id,
          MAX(id) as max_id
        FROM messages
        WHERE sender_id = ? OR recipient_id = ?
        GROUP BY contact_id
      ) latest ON u.id = latest.contact_id
      INNER JOIN messages m ON m.id = latest.max_id
      WHERE u.status = 'Active'
      ORDER BY m.created_at DESC
    `;

    db.query(query, [userId, userId, userId, userId], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results || []);
      }
    });
  });
}

/**
 * Get messages between two users
 * @param {Object} db - Database connection
 * @param {string} userId - Current user ID
 * @param {string} contactId - Contact user ID
 * @param {number} limit - Message limit
 * @param {number} offset - Offset for pagination
 * @returns {Promise<Array>} - List of messages
 */
async function getMessages(db, userId, contactId, limit = 50, offset = 0) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT 
        m.*,
        u.name as sender_name,
        u.role as sender_role
      FROM messages m
      JOIN users u ON m.sender_id = u.id
      WHERE (m.sender_id = ? AND m.recipient_id = ?)
         OR (m.sender_id = ? AND m.recipient_id = ?)
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?
    `;

    db.query(query, [userId, contactId, contactId, userId, limit, offset], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results.reverse() || []);
      }
    });
  });
}

/**
 * Send a message
 * @param {Object} db - Database connection
 * @param {Object} message - Message object
 * @returns {Promise<Object>} - Sent message
 */
async function sendMessage(db, message) {
  return new Promise((resolve, reject) => {
    const query = `
      INSERT INTO messages 
      (sender_id, sender_role, recipient_id, recipient_role, subject, content, message_type, priority, parent_id, file_url, file_name, file_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    const params = [
      message.sender_id,
      message.sender_role,
      message.recipient_id,
      message.recipient_role,
      message.subject || null,
      message.content || '',
      message.message_type || 'direct',
      message.priority || 'normal',
      message.parent_id || null,
      message.file_url || null,
      message.file_name || null,
      message.file_type || null
    ];

    db.query(query, params, (err, result) => {
      if (err) {
        reject(err);
      } else {
        const insertId = result.insertId || result.lastInsertRowid;

        // Create notification for recipient
        createNotification(db, {
          user_id: message.recipient_id,
          type: 'message',
          title: `New message from ${message.sender_name}`,
          content: message.content.substring(0, 100) + (message.content.length > 100 ? '...' : ''),
          reference_id: insertId.toString()
        }).catch(err => console.error('Notification error:', err));

        resolve({
          id: insertId,
          ...message,
          created_at: new Date()
        });
      }
    });
  });
}

/**
 * Send broadcast message
 * @param {Object} db - Database connection
 * @param {Object} message - Message object
 * @param {Array} recipients - Array of recipient IDs
 * @returns {Promise<Array>} - Sent messages
 */
async function sendBroadcast(db, message, recipients) {
  const sentMessages = [];

  for (const recipient of recipients) {
    try {
      const msg = await sendMessage(db, {
        ...message,
        recipient_id: recipient.id,
        recipient_role: recipient.role,
        message_type: 'broadcast'
      });
      sentMessages.push(msg);
    } catch (err) {
      console.error(`Failed to send broadcast to ${recipient.id}:`, err);
    }
  }

  return sentMessages;
}

/**
 * Mark messages as read
 * @param {Object} db - Database connection
 * @param {string} userId - User ID
 * @param {string} senderId - Sender ID
 * @returns {Promise<void>}
 */
async function markAsRead(db, userId, senderId) {
  return new Promise((resolve, reject) => {
    const query = `
      UPDATE messages 
      SET is_read = TRUE, read_at = NOW()
      WHERE recipient_id = ? AND sender_id = ? AND is_read = FALSE
    `;

    db.query(query, [userId, senderId], (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

/**
 * Get unread message count
 * @param {Object} db - Database connection
 * @param {string} userId - User ID
 * @returns {Promise<number>}
 */
async function getUnreadCount(db, userId) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT COUNT(*) as count 
      FROM messages 
      WHERE recipient_id = ? AND is_read = FALSE
    `;

    db.query(query, [userId], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results[0]?.count || 0);
      }
    });
  });
}

/**
 * Update user presence
 * @param {Object} db - Database connection
 * @param {string} userId - User ID
 * @param {string} status - online, away, offline
 * @returns {Promise<void>}
 */
async function updatePresence(db, userId, status) {
  return new Promise((resolve, reject) => {
    const query = `
      INSERT INTO user_presence (user_id, status, last_seen)
      VALUES (?, ?, NOW())
      ON DUPLICATE KEY UPDATE 
        status = VALUES(status),
        last_seen = VALUES(last_seen)
    `;

    db.query(query, [userId, status], (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

/**
 * Create notification
 * @param {Object} db - Database connection
 * @param {Object} notification - Notification object
 * @returns {Promise<void>}
 */
async function createNotification(db, notification) {
  return new Promise((resolve, reject) => {
    const query = `
      INSERT INTO notifications (user_id, type, title, content, reference_id)
      VALUES (?, ?, ?, ?, ?)
    `;

    db.query(query, [
      notification.user_id,
      notification.type,
      notification.title,
      notification.content,
      notification.reference_id
    ], (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

/**
 * Get notifications for user
 * @param {Object} db - Database connection
 * @param {string} userId - User ID
 * @param {boolean} unreadOnly - Get only unread
 * @returns {Promise<Array>}
 */
async function getNotifications(db, userId, unreadOnly = false) {
  return new Promise((resolve, reject) => {
    let query = `
      SELECT * FROM notifications 
      WHERE user_id = ?
      ${unreadOnly ? 'AND is_read = FALSE' : ''}
      ORDER BY created_at DESC
      LIMIT 50
    `;

    db.query(query, [userId], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results || []);
      }
    });
  });
}

/**
 * Mark notification as read
 * @param {Object} db - Database connection
 * @param {number} notificationId - Notification ID
 * @returns {Promise<void>}
 */
async function markNotificationAsRead(db, notificationId) {
  return new Promise((resolve, reject) => {
    const query = 'UPDATE notifications SET is_read = TRUE WHERE id = ?';
    db.query(query, [notificationId], (err) => {
      if (err) {
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

module.exports = {
  canSendMessage,
  getContacts,
  getConversations,
  getMessages,
  sendMessage,
  sendBroadcast,
  markAsRead,
  getUnreadCount,
  updatePresence,
  createNotification,
  getNotifications,
  markNotificationAsRead
};
