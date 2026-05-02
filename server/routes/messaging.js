/**
 * Professional Messaging System
 * WhatsApp/Messenger-style real-time chat
 * 
 * Features:
 * - Real-time messaging with WebSocket
 * - Typing indicators
 * - Online/offline status
 * - Read receipts (✓ ✓✓)
 * - Message reactions
 * - File attachments
 * - Search conversations
 * - Role-based permissions
 */

const express = require('express');
const router = express.Router();

// Import message controller
const messageController = require('../controllers/messageController');

// In-memory store for online users and typing status
const onlineUsers = new Map();  // userId -> socketId
const typingUsers = new Map();  // userId -> {typingTo: userId, timeout: timer}

// ========================================
// MESSAGE ROUTES
// ========================================

// Get all contacts (role-based filtering)
router.get('/contacts', messageController.getContacts);

// Get conversations list
router.get('/conversations', messageController.getConversations);

// Get messages with specific user
router.get('/:contactId', messageController.getMessages);

// Send message
router.post('/send', messageController.sendMessage);

// Send broadcast (Dean/Admin only)
router.post('/broadcast', messageController.sendBroadcast);

// Mark messages as read
router.put('/:userId/read', messageController.markAsRead);

// Get unread count
router.get('/unread/count', messageController.getUnreadCount);

// Update presence status
router.post('/presence', messageController.updatePresence);

// Get message analytics
router.get('/analytics', messageController.getAnalytics);

// Edit message
router.put('/:messageId/edit', messageController.editMessage);

// Delete message
router.delete('/:messageId', messageController.deleteMessage);

// File upload
const fileUploadController = require('../controllers/fileUploadController');
router.post('/upload', fileUploadController.uploadFile);
router.delete('/upload/:filename', fileUploadController.deleteFile);

// ========================================
// WEBSOCKET HANDLER
// ========================================

function initializeWebSocket(io) {
    io.on('connection', (socket) => {
        console.log('✅ User connected:', socket.id);

        // User joins with their userId
        socket.on('join', (userId) => {
            socket.userId = userId;
            onlineUsers.set(userId, socket.id);
            
            // Join personal room
            socket.join(`user:${userId}`);
            
            // Broadcast online status
            socket.broadcast.emit('user:online', { userId, status: 'online' });
            
            console.log(`👤 User ${userId} is now online`);
        });

        // Handle new message
        socket.on('message:send', async (data) => {
            try {
                const { sender_id, recipient_id, content, message_type } = data;
                
                // Emit to recipient in real-time
                io.to(`user:${recipient_id}`).emit('message:received', {
                    sender_id,
                    recipient_id,
                    content,
                    message_type: message_type || 'text',
                    timestamp: new Date().toISOString(),
                    status: 'delivered'
                });

                // Also emit back to sender for confirmation
                socket.emit('message:sent', {
                    sender_id,
                    recipient_id,
                    content,
                    timestamp: new Date().toISOString(),
                    status: 'delivered'
                });

            } catch (error) {
                console.error('WebSocket message error:', error);
                socket.emit('message:error', { error: 'Failed to send message' });
            }
        });

        // Handle typing indicator
        socket.on('typing:start', (data) => {
            const { userId, typingTo } = data;
            
            // Store typing status
            typingUsers.set(userId, { typingTo, timestamp: Date.now() });
            
            // Notify the other user
            io.to(`user:${typingTo}`).emit('typing:started', { userId });
        });

        socket.on('typing:stop', (data) => {
            const { userId, typingTo } = data;
            
            typingUsers.delete(userId);
            io.to(`user:${typingTo}`).emit('typing:stopped', { userId });
        });

        // Handle read receipts
        socket.on('message:read', (data) => {
            const { messageId, userId, senderId } = data;
            
            // Notify sender that their message was read
            io.to(`user:${senderId}`).emit('message:read_receipt', {
                messageId,
                readBy: userId,
                readAt: new Date().toISOString()
            });
        });

        // Handle message reactions
        socket.on('message:react', (data) => {
            const { messageId, userId, reaction } = data;
            
            // Broadcast to all users in conversation
            io.emit('message:reaction_added', {
                messageId,
                userId,
                reaction
            });
        });

        // Handle user disconnect
        socket.on('disconnect', () => {
            if (socket.userId) {
                onlineUsers.delete(socket.userId);
                
                // Broadcast offline status
                socket.broadcast.emit('user:offline', { 
                    userId: socket.userId, 
                    status: 'offline' 
                });
                
                console.log(`❌ User ${socket.userId} disconnected`);
            }
        });

        // Handle errors
        socket.on('error', (error) => {
            console.error('Socket error:', error);
        });
    });

    // Make io available globally for HTTP routes to emit events
    global.socketIO = io;
    
    console.log('🔌 WebSocket server initialized');
}

// ========================================
// HELPER FUNCTIONS
// ========================================

// Check if user is online
function isUserOnline(userId) {
    return onlineUsers.has(userId);
}

// Get all online users
function getOnlineUsers() {
    return Array.from(onlineUsers.keys());
}

// Emit event to specific user
function emitToUser(userId, event, data) {
    if (global.socketIO) {
        global.socketIO.to(`user:${userId}`).emit(event, data);
    }
}

// Broadcast to all users
function broadcast(event, data) {
    if (global.socketIO) {
        global.socketIO.emit(event, data);
    }
}

module.exports = {
    router,
    initializeWebSocket,
    isUserOnline,
    getOnlineUsers,
    emitToUser,
    broadcast
};
