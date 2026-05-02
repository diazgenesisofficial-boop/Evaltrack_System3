/**
 * Socket.io Message Handler
 * Handles real-time messaging events
 */
const messageService = require('../../services/messageService');

// Track connected users and their socket IDs
const connectedUsers = new Map();
const userTypingStatus = new Map();

function initializeMessageHandler(io, socket, db) {
  const userId = socket.userId;
  const userRole = socket.userRole;
  const userName = socket.userName;

  // Register user connection
  connectedUsers.set(userId, {
    socketId: socket.id,
    userId: userId,
    userRole: userRole,
    userName: userName,
    connectedAt: new Date()
  });

  // Update user presence to online
  messageService.updatePresence(db, userId, 'online').catch(err => {
    console.error('Error updating presence:', err);
  });

  // Join user-specific room for direct messages
  socket.join(`user:${userId}`);

  // Join role-specific room for broadcasts
  socket.join(`role:${userRole}`);

  // Notify contacts that user is online
  socket.broadcast.emit('user:online', {
    userId: userId,
    userName: userName,
    userRole: userRole,
    timestamp: new Date()
  });

  // Handle joining a conversation room
  socket.on('conversation:join', (data) => {
    const { contactId } = data;
    const roomId = getConversationRoom(userId, contactId);
    socket.join(roomId);
    
    // Mark messages as read
    messageService.markAsRead(db, userId, contactId).catch(err => {
      console.error('Error marking messages as read:', err);
    });

    // Notify other user that messages are read
    socket.to(`user:${contactId}`).emit('messages:read', {
      by: userId,
      timestamp: new Date()
    });
  });

  // Handle leaving a conversation room
  socket.on('conversation:leave', (data) => {
    const { contactId } = data;
    const roomId = getConversationRoom(userId, contactId);
    socket.leave(roomId);
  });

  // Handle new message
  socket.on('message:send', async (data, callback) => {
    try {
      const { recipientId, content, messageType = 'direct', priority = 'normal' } = data;

      // Validate recipient is allowed based on role
      const contacts = await messageService.getContacts(db, userId, userRole);
      const isValidRecipient = contacts.some(c => c.id === recipientId);

      if (!isValidRecipient) {
        return callback({
          success: false,
          error: 'Invalid recipient for your role'
        });
      }

      // Get recipient role
      const recipient = contacts.find(c => c.id === recipientId);
      
      // Save message to database
      const message = await messageService.sendMessage(db, {
        sender_id: userId,
        sender_role: userRole,
        sender_name: userName,
        recipient_id: recipientId,
        recipient_role: recipient.role,
        content: content,
        message_type: messageType,
        priority: priority
      });

      // Prepare message payload
      const messagePayload = {
        id: message.id,
        sender_id: userId,
        sender_name: userName,
        sender_role: userRole,
        recipient_id: recipientId,
        content: content,
        message_type: messageType,
        priority: priority,
        created_at: message.created_at,
        is_read: false
      };

      // Emit to conversation room
      const roomId = getConversationRoom(userId, recipientId);
      io.to(roomId).emit('message:received', messagePayload);

      // Emit to recipient's personal room if not in conversation
      io.to(`user:${recipientId}`).emit('message:notification', {
        ...messagePayload,
        unread_count: await messageService.getUnreadCount(db, recipientId)
      });

      callback({
        success: true,
        message: messagePayload
      });
    } catch (err) {
      console.error('Error sending message:', err);
      callback({
        success: false,
        error: 'Failed to send message'
      });
    }
  });

  // Handle typing indicator
  socket.on('typing:start', (data) => {
    const { recipientId } = data;
    const roomId = getConversationRoom(userId, recipientId);
    
    userTypingStatus.set(userId, {
      recipientId: recipientId,
      timestamp: new Date()
    });

    socket.to(roomId).emit('typing:started', {
      userId: userId,
      userName: userName,
      timestamp: new Date()
    });
  });

  // Handle typing stopped
  socket.on('typing:stop', (data) => {
    const { recipientId } = data;
    const roomId = getConversationRoom(userId, recipientId);
    
    userTypingStatus.delete(userId);

    socket.to(roomId).emit('typing:stopped', {
      userId: userId,
      timestamp: new Date()
    });
  });

  // Handle broadcast message
  socket.on('broadcast:send', async (data, callback) => {
    try {
      // Only admin, dean, and program_head can broadcast
      if (!['admin', 'dean', 'program_head'].includes(userRole)) {
        return callback({
          success: false,
          error: 'Unauthorized to send broadcasts'
        });
      }

      const { recipients, subject, content, priority = 'normal' } = data;

      const broadcastPromises = recipients.map(async (recipient) => {
        const message = await messageService.sendMessage(db, {
          sender_id: userId,
          sender_role: userRole,
          sender_name: userName,
          recipient_id: recipient.id,
          recipient_role: recipient.role,
          subject: subject,
          content: content,
          message_type: 'broadcast',
          priority: priority
        });

        // Emit to recipient
        io.to(`user:${recipient.id}`).emit('broadcast:received', {
          id: message.id,
          sender_id: userId,
          sender_name: userName,
          sender_role: userRole,
          subject: subject,
          content: content,
          priority: priority,
          created_at: message.created_at
        });

        return message;
      });

      await Promise.all(broadcastPromises);

      callback({
        success: true,
        sent_count: recipients.length
      });
    } catch (err) {
      console.error('Error sending broadcast:', err);
      callback({
        success: false,
        error: 'Failed to send broadcast'
      });
    }
  });

  // Handle message read receipt
  socket.on('message:read', async (data) => {
    const { senderId } = data;
    
    try {
      await messageService.markAsRead(db, userId, senderId);
      
      // Notify sender that messages are read
      io.to(`user:${senderId}`).emit('messages:read', {
        by: userId,
        timestamp: new Date()
      });
    } catch (err) {
      console.error('Error marking messages as read:', err);
    }
  });

  // Handle disconnect
  socket.on('disconnect', async (reason) => {
    console.log(`User ${userId} disconnected: ${reason}`);
    
    connectedUsers.delete(userId);
    userTypingStatus.delete(userId);

    // Update presence to offline
    try {
      await messageService.updatePresence(db, userId, 'offline');
      
      // Notify contacts that user is offline
      socket.broadcast.emit('user:offline', {
        userId: userId,
        timestamp: new Date()
      });
    } catch (err) {
      console.error('Error updating presence on disconnect:', err);
    }
  });

  // Send initial connection success
  socket.emit('connection:success', {
    userId: userId,
    userName: userName,
    userRole: userRole,
    connectedAt: new Date()
  });
}

// Helper function to create consistent room IDs
function getConversationRoom(userId1, userId2) {
  const ids = [userId1, userId2].sort();
  return `conversation:${ids[0]}:${ids[1]}`;
}

// Get online users
function getOnlineUsers() {
  return Array.from(connectedUsers.values()).map(user => ({
    userId: user.userId,
    userName: user.userName,
    userRole: user.userRole
  }));
}

module.exports = {
  initializeMessageHandler,
  getOnlineUsers,
  getConversationRoom
};
