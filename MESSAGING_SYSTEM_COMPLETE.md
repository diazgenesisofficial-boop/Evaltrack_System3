# EvalTrack Real-Time Messaging System - Complete Setup Guide

## Overview
The EvalTrack messaging system is now fully operational with real-time communication capabilities using WebSocket (Socket.IO) and polling fallback. The system supports:

- ✅ Real-time message sending and receiving
- ✅ Message editing and deletion
- ✅ Typing indicators
- ✅ Online/offline status
- ✅ Read receipts
- ✅ File attachments
- ✅ Role-based permissions
- ✅ WebSocket with polling fallback

## System Architecture

### Frontend Components
1. **messenger.js** - Core Professional Messenger class with all messaging functionality
2. **messages.js** - Initialization script for each page (StudentPage, ProgramHeadPage, AdminPage)
3. **messenger.css** - Styling for the messenger UI

### Backend Components
1. **Socket.io Server** (`server/socket/index.js`) - WebSocket connection management
2. **Message Handler** (`server/socket/handlers/messageHandler.js`) - Real-time event handling
3. **Message Controller** (`server/controllers/messageController.js`) - HTTP API endpoints
4. **Message Service** (`server/services/messageService.js`) - Database operations
5. **Database Schema** - Messages table with edit/delete support

## Implemented Features

### 1. Message Sending
- Users can send text messages to contacts
- Supports file attachments (images, PDFs, documents)
- Max file size: 5MB
- Real-time delivery via WebSocket
- HTTP fallback for disconnected clients

**Usage:**
```javascript
// Message is sent when user clicks send button or presses Enter+Shift
// Input field is auto-cleared after sending
messenger.sendMessage();
```

### 2. Message Editing
- Edit messages within 5 minutes (for students)
- No time limit for other roles
- Edited messages show "(edited)" indicator
- Real-time update via WebSocket

**Usage:**
- Click the edit button (pencil icon) on your message
- Modify the content in the prompt dialog
- Click OK to save

### 3. Message Deletion
- Delete messages within 5 minutes (for students)
- No time limit for other roles
- Deleted messages show placeholder text
- Real-time deletion via WebSocket

**Usage:**
- Click the delete button (trash icon) on your message
- Confirm deletion
- Message is removed from view

### 4. Real-Time Updates
- **WebSocket**: Instant delivery when users are connected
- **Polling**: 5-second fallback for disconnected clients
- **Typing Indicators**: Shows when someone is typing
- **Online Status**: Green/red indicator for user availability

### 5. Role-Based Permissions

| Role | Can Message |
|------|-------------|
| Student | Program Head (own), Instructors |
| Instructor | Program Head, Dean, Students |
| Program Head | Dean, Instructors, Students (own program) |
| Dean | Program Heads, Instructors, Students, Admin |
| Admin | Everyone |

## API Endpoints

### Messages API (`/api/messages/`)

#### GET `/contacts`
Get list of contacts based on user role
```javascript
Response: {
  success: true,
  contacts: { role: [...] }, // Grouped by role
  total: number
}
```

#### GET `/:contactId`
Get all messages with a specific contact
```javascript
Response: {
  success: true,
  messages: [...],
  pagination: { limit, offset, hasMore }
}
```

#### POST `/send`
Send a new message
```javascript
Body: {
  recipient_id: string,
  content: string,
  file_url?: string,
  file_name?: string,
  file_type?: string
}
Response: {
  success: true,
  data: { id, created_at, ... }
}
```

#### PUT `/:messageId/edit`
Edit a message
```javascript
Body: { content: string }
Response: {
  success: true,
  message: { id, content, is_edited: true, edited_at }
}
```

#### DELETE `/:messageId`
Delete a message
```javascript
Response: {
  success: true,
  message: "Message deleted successfully"
}
```

#### PUT `/:contactId/read`
Mark messages as read
```javascript
Response: {
  success: true,
  message: "Messages marked as read"
}
```

#### POST `/presence`
Update online status
```javascript
Body: { status: 'online|away|offline' }
Response: {
  success: true,
  message: "Presence updated"
}
```

## WebSocket Events

### Client → Server

```javascript
// Join a specific conversation
socket.emit('conversation:join', { contactId });

// Leave a conversation
socket.emit('conversation:leave', { contactId });

// Send a message
socket.emit('message:send', {
  recipientId, content, messageType
}, callback);

// Send typing indicator
socket.emit('typing:start', { recipientId });
socket.emit('typing:stop', { recipientId });

// Mark messages as read
socket.emit('message:read', { senderId });
```

### Server → Client

```javascript
// Receive a message
socket.on('message:received', (messageData));

// Message was edited
socket.on('message:edited', { messageId, content, editedAt });

// Message was deleted
socket.on('message:deleted', { messageId, deletedAt });

// User is typing
socket.on('typing:started', { userId, userName });
socket.on('typing:stopped', { userId });

// User status changed
socket.on('user:online', { userId, userName, userRole });
socket.on('user:offline', { userId });

// Messages marked as read
socket.on('messages:read', { by, timestamp });
```

## Testing the System

### 1. Test Message Sending
1. Log in as different users (Student, Instructor, Program Head, Admin, Dean)
2. Navigate to Messages/Admin Messages section
3. Select a contact from the list
4. Type a message and press Enter or click Send button
5. Verify message appears in chat
6. Open another browser/tab as different user
7. Verify message is received in real-time

### 2. Test Message Editing
1. Send a message
2. Click the edit button (pencil icon)
3. Modify the message
4. Verify "(edited)" tag appears
5. Refresh the page - verify edit persists

### 3. Test Message Deletion
1. Send a message
2. Click the delete button (trash icon)
3. Confirm deletion
4. Verify message shows "🗑️ This message was deleted"
5. Refresh the page - verify deletion persists

### 4. Test Real-Time Communication
1. Open two browser windows (different users)
2. Select same contact in both
3. Send message from User 1
4. Verify it appears instantly in User 2's window
5. Send reply from User 2
6. Verify it appears instantly in User 1's window

### 5. Test Typing Indicators
1. Open two browser windows
2. In User 1 window, start typing in message input
3. Verify typing indicator appears in User 2's window
4. Stop typing in User 1
5. Verify typing indicator disappears in User 2

### 6. Test Offline Functionality
1. Send a message while online
2. Close browser (simulating disconnect)
3. Wait 5 seconds (polling interval)
4. Verify message appears in chat when reconnected
5. Receive message from another user
6. Verify it appears after reconnection

### 7. Test Role-Based Permissions
1. Log in as Student
2. Verify can only see Program Head and Instructors in contacts
3. Try to send message to Dean - should be blocked
4. Log in as Admin
5. Verify can see all users in contacts

## Database Schema

### messages table
```sql
CREATE TABLE messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sender_id VARCHAR(50) NOT NULL,
  sender_role ENUM(...),
  recipient_id VARCHAR(50),
  recipient_role ENUM(...),
  subject VARCHAR(255),
  content TEXT NOT NULL,
  message_type ENUM('direct', 'broadcast', ...),
  priority ENUM('low', 'normal', 'high', 'urgent'),
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP NULL,
  is_edited BOOLEAN DEFAULT FALSE,
  edited_at TIMESTAMP NULL,
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  ...indexes and foreign keys...
);
```

## Configuration

### API Base URL
The system automatically detects the API URL:
- **Development**: `http://localhost:3000/api`
- **Production**: `https://evaltrack-system.onrender.com/api` (or custom URL)

Override in JavaScript:
```javascript
window.API_BASE_URL = 'https://your-api-url/api';
```

### WebSocket Configuration
Socket.IO connects automatically with:
- Reconnection enabled
- Reconnection delay: 1-5 seconds
- Max reconnection attempts: 5

## Troubleshooting

### Messages not sending
1. Check browser console for errors (F12)
2. Verify API URL is correct
3. Check authentication token in localStorage
4. Verify backend is running
5. Check recipient is in allowed contacts list

### WebSocket not connecting
1. Verify Socket.IO library is loaded (`<script src="/socket.io/socket.io.js">`)
2. Check CORS settings in server
3. Check firewall/proxy blocking WebSocket
4. System will fall back to polling automatically

### Messages not real-time
1. WebSocket connection may be offline
2. System is using 5-second polling fallback
3. Refresh messages manually if needed
4. Check network tab in browser dev tools

### Edit/Delete not working
1. Check if message is within time limit (5 mins for students)
2. Verify user is message sender
3. Check browser console for errors
4. Verify backend permissions

## Future Enhancements
- [ ] Group messaging
- [ ] Message reactions/emojis
- [ ] Audio/video calls
- [ ] Message search with filters
- [ ] Message encryption
- [ ] Message expiration
- [ ] Message scheduling
- [ ] Rich text editor
- [ ] Voice messages
- [ ] Message quotes/replies

## Support
For issues or questions, contact the development team or check the backend logs at:
- Backend: `server/` directory
- Frontend: Browser console (F12)
- Database: Check SQL logs

---

**System Status**: ✅ Fully Operational
**Last Updated**: April 21, 2026
**Version**: 1.0.0
