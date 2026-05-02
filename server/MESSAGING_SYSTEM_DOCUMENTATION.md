# EvalTrack Messaging System - Complete Documentation

## 📋 Overview

The EvalTrack messaging system is a **secure, role-based communication platform** designed for academic evaluation management. It enforces strict permission rules to ensure proper communication hierarchy between Students, Program Heads, and Dean/Admin users.

---

## 🎯 Core Architecture

### System Design
- **Backend**: Node.js/Express with MySQL
- **Authentication**: JWT token-based
- **Real-time**: Socket.io integration (optional)
- **Security**: Role-based access control (RBAC) at both database and API levels

### Key Features
1. ✅ One-to-one private messaging
2. ✅ Role-based communication restrictions
3. ✅ Broadcast/Announcement system (Dean/Admin only)
4. ✅ Message read status tracking
5. ✅ Contact filtering by role permissions
6. ✅ System notifications
7. ✅ Message priority levels

---

## 👥 Role-Based Permissions

### 🎓 Student
**Can send messages to:**
- ✅ Program Head (only their own department/program)
- ✅ Instructors

**Cannot message:**
- ❌ Dean directly
- ❌ Other Students
- ❌ Admin

**Can receive messages from:**
- Program Head
- Instructors
- System notifications

---

### 🧑‍💼 Program Head
**Can send messages to:**
- ✅ Dean
- ✅ Instructors
- ✅ Students (in their own program only)

**Can receive messages from:**
- Students
- Dean
- Instructors

---

### 🏛️ Dean
**Can send messages to:**
- ✅ Program Heads
- ✅ Instructors
- ✅ Students
- ✅ Admin
- ✅ Broadcast to all users

**Can receive messages from:**
- Program Heads
- Instructors
- Students

---

### 👨‍💼 Admin
**Can send messages to:**
- ✅ Everyone (Dean, Program Heads, Instructors, Students)
- ✅ System-wide broadcasts

**Can receive messages from:**
- All users

---

## 🔐 Security Rules

### Strict Enforcement
1. **Role Spoofing Prevention**: Backend validates actual user role from database
2. **Permission Validation**: Every message send request checks role hierarchy
3. **Program Isolation**: Students can only message their own Program Head
4. **Authentication Required**: All endpoints require valid JWT token
5. **Input Sanitization**: All message content is validated and sanitized

### Permission Matrix

| Sender ↓ / Recipient → | Student | Instructor | Program Head | Dean | Admin |
|------------------------|---------|------------|--------------|------|-------|
| **Student**            | ❌      | ✅         | ✅ (own)     | ❌   | ❌    |
| **Instructor**         | ✅      | ❌         | ✅           | ✅   | ❌    |
| **Program Head**       | ✅ (own)| ✅         | ❌           | ✅   | ❌    |
| **Dean**               | ✅      | ✅         | ✅           | ❌   | ✅    |
| **Admin**              | ✅      | ✅         | ✅           | ✅   | ❌    |

---

## 📦 Database Schema

### Messages Table
```sql
CREATE TABLE messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sender_id VARCHAR(50) NOT NULL,
  sender_role ENUM('admin', 'dean', 'program_head', 'instructor', 'student') NOT NULL,
  recipient_id VARCHAR(50) NULL,  -- NULL for broadcasts
  recipient_role ENUM('admin', 'dean', 'program_head', 'instructor', 'student') NULL,
  subject VARCHAR(255),
  content TEXT NOT NULL,
  message_type ENUM('direct', 'broadcast', 'announcement', 'system_notification') DEFAULT 'direct',
  priority ENUM('low', 'normal', 'high', 'urgent') DEFAULT 'normal',
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP NULL,
  read_status ENUM('unread', 'read', 'delivered') DEFAULT 'unread',
  parent_id INT NULL,  -- For threaded replies
  broadcast_flag BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  INDEX idx_sender (sender_id),
  INDEX idx_recipient (recipient_id),
  INDEX idx_created (created_at),
  INDEX idx_message_type (message_type),
  INDEX idx_priority (priority),
  INDEX idx_is_read (is_read),
  INDEX idx_broadcast (broadcast_flag),
  FOREIGN KEY (parent_id) REFERENCES messages(id) ON DELETE SET NULL
);
```

### Supporting Tables
- **user_presence**: Tracks online status
- **message_attachments**: File attachments (future enhancement)
- **notifications**: System notifications
- **message_read_receipts**: Read tracking for broadcasts

---

## 🔌 API Endpoints

### Base URL
```
/api/messages
```

### Authentication
All endpoints require JWT token in Authorization header:
```
Authorization: Bearer <token>
```

---

### 1. Get Available Contacts
**GET** `/api/messages/contacts`

**Description**: Returns list of users the current user can message based on role permissions.

**Response**:
```json
{
  "success": true,
  "contacts": [
    {
      "id": "user123",
      "name": "John Doe",
      "email": "john@school.edu",
      "role": "program_head",
      "program": "BSIT",
      "status": "online",
      "last_seen": "2024-01-15T10:30:00Z"
    }
  ],
  "total": 1
}
```

---

### 2. Send Message
**POST** `/api/messages/send`

**Description**: Send a direct message to a user (with role validation).

**Request Body**:
```json
{
  "recipient_id": "user123",
  "recipient_role": "program_head",  // Optional, will be validated from DB
  "subject": "Question about evaluation",
  "content": "Hello, I have a question...",
  "message_type": "direct",
  "priority": "normal"
}
```

**Success Response** (200):
```json
{
  "success": true,
  "message": "Message sent successfully",
  "data": {
    "id": 45,
    "sender_id": "student001",
    "sender_role": "student",
    "recipient_id": "user123",
    "recipient_role": "program_head",
    "content": "Hello, I have a question...",
    "message_type": "direct",
    "created_at": "2024-01-15T10:30:00Z"
  }
}
```

**Error Response** (403 - Permission Denied):
```json
{
  "success": false,
  "message": "You do not have permission to message users with role: dean",
  "allowed_roles": ["program_head", "instructor"]
}
```

---

### 3. Get Messages with Contact
**GET** `/api/messages/:contactId`

**Description**: Retrieve conversation history with a specific user.

**Query Parameters**:
- `limit` (optional): Number of messages (default: 50)
- `offset` (optional): Pagination offset (default: 0)

**Response**:
```json
{
  "success": true,
  "messages": [
    {
      "id": 45,
      "sender_id": "student001",
      "sender_name": "Jane Student",
      "sender_role": "student",
      "recipient_id": "user123",
      "content": "Hello, I have a question...",
      "is_read": true,
      "read_at": "2024-01-15T10:31:00Z",
      "created_at": "2024-01-15T10:30:00Z"
    }
  ],
  "pagination": {
    "limit": 50,
    "offset": 0,
    "hasMore": false
  }
}
```

---

### 4. Send Broadcast/Announcement
**POST** `/api/messages/broadcast`

**Description**: Send message to multiple users (Dean/Admin only, or Program Head to their program).

**Request Body**:
```json
{
  "subject": "Important Announcement",
  "content": "All students must submit evaluations by Friday.",
  "priority": "high",
  "recipients": [
    {"id": "student001", "role": "student"},
    {"id": "student002", "role": "student"}
  ]
}
```

**Success Response**:
```json
{
  "success": true,
  "message": "Broadcast sent to 50 recipients",
  "data": {
    "sent_count": 50
  }
}
```

---

### 5. Mark Messages as Read
**PUT** `/api/messages/:userId/read`

**Description**: Mark all messages from a specific sender as read.

**Response**:
```json
{
  "success": true,
  "message": "Messages marked as read"
}
```

---

### 6. Get Unread Count
**GET** `/api/messages/unread-count`

**Response**:
```json
{
  "success": true,
  "count": 5
}
```

---

### 7. Get Conversations List
**GET** `/api/messages/conversations`

**Description**: Get list of all conversations with last message preview.

**Response**:
```json
{
  "success": true,
  "conversations": [
    {
      "contact_id": "user123",
      "contact_name": "John Doe",
      "contact_role": "program_head",
      "contact_status": "online",
      "last_message": "Your evaluation has been reviewed.",
      "last_message_time": "2024-01-15T10:30:00Z",
      "last_sender_id": "user123",
      "unread_count": 2
    }
  ]
}
```

---

### 8. Update Presence Status
**POST** `/api/messages/presence`

**Request Body**:
```json
{
  "status": "online"  // online, away, offline
}
```

---

### 9. Get Message Analytics (Admin/Dean)
**GET** `/api/messages/analytics`

**Response**:
```json
{
  "success": true,
  "stats": {
    "sent": 25,
    "received": 40,
    "unread": 5,
    "readRate": 85,
    "activeConversations": 12,
    "broadcasts": 3,
    "onlineNow": 45,
    "avgResponseTime": "--",
    "sentTrend": 15,
    "receivedTrend": -5
  }
}
```

---

## 🔄 Message Flow Examples

### Example 1: Student → Program Head
```
1. Student logs in → JWT token contains role: "student"
2. Student requests /api/messages/contacts
   → Backend filters: only returns program_head (same program) + instructors
3. Student selects Program Head → sends POST /api/messages/send
   → Backend validates: student CAN message program_head ✅
   → Message saved to database
   → Notification created for Program Head
4. Program Head receives message (via polling or Socket.io)
5. Program Head replies → Backend validates: program_head CAN message student ✅
```

### Example 2: Student tries to message Dean (BLOCKED)
```
1. Student attempts POST /api/messages/send
   Body: { recipient_id: "dean001", content: "Hello Dean" }
2. Backend retrieves recipient from DB → role: "dean"
3. Backend checks: canSendMessage("student", "dean") → FALSE ❌
4. Returns 403 error:
   {
     "success": false,
     "message": "You do not have permission to message users with role: dean",
     "allowed_roles": ["program_head", "instructor"]
   }
```

### Example 3: Dean Broadcast to All Program Heads
```
1. Dean sends POST /api/messages/broadcast
   Body: { 
     content: "Meeting tomorrow at 10 AM",
     recipients: [{id: "ph1", role: "program_head"}, ...]
   }
2. Backend validates: dean CAN broadcast ✅
3. Creates individual message records for each Program Head
4. Each Program Head receives notification
```

---

## 🛡️ Security Implementation

### 1. Permission Validation Function
```javascript
function canSendMessage(senderRole, recipientRole) {
  const permissions = {
    'student': ['program_head', 'instructor'],
    'instructor': ['program_head', 'dean', 'student'],
    'program_head': ['dean', 'instructor', 'student'],
    'dean': ['program_head', 'instructor', 'student', 'admin'],
    'admin': ['dean', 'program_head', 'instructor', 'student']
  };
  return permissions[senderRole]?.includes(recipientRole) || false;
}
```

### 2. Recipient Role Verification
```javascript
// ALWAYS verify recipient role from database, never trust client
const [recipient] = await db.query(
  'SELECT id, role, program FROM users WHERE id = ?', 
  [recipient_id]
);

const actualRecipientRole = recipient.role; // Use THIS, not from request body

// Validate permissions
if (!canSendMessage(senderRole, actualRecipientRole)) {
  return res.status(403).json({ error: 'Permission denied' });
}
```

### 3. Program Isolation for Students
```sql
-- Students can only see their own Program Head
SELECT u.id, u.name, u.role 
FROM users u
WHERE u.role = 'program_head' 
  AND u.program = (SELECT program FROM users WHERE id = ?)
```

---

## 📱 Frontend Integration

### Student Page (student.html)
- Contact list filtered to show only Program Head + Instructors
- Send message form with role validation
- Real-time message updates (5-second polling)
- Unread message badge in sidebar

### Program Head Page (ProgramHead.html)
- Contact list shows Dean + Instructors + Students (own program)
- Can initiate broadcasts to own program students
- Message analytics dashboard
- Unread count tracking

### Admin/Dean Page (admin.html)
- Full access to all users
- Broadcast functionality with role filtering
- System-wide announcements
- Message analytics and reporting

---

## 🚀 Deployment Checklist

- [ ] Run database migration: `003_messaging_system.sql`
- [ ] Verify JWT_SECRET is set in `.env`
- [ ] Test role-based permissions for each user type
- [ ] Verify students cannot message Dean
- [ ] Verify students only see their own Program Head
- [ ] Test broadcast functionality (Dean/Admin only)
- [ ] Check Socket.io integration for real-time updates
- [ ] Verify message read status tracking
- [ ] Test on mobile devices (responsive design)
- [ ] Load test with multiple concurrent users

---

## 🐛 Troubleshooting

### Issue: Student can message Dean
**Solution**: Verify `canSendMessage()` function is being called in messageController.js

### Issue: Contacts not filtering properly
**Solution**: Check user's role in JWT token matches database role

### Issue: Messages not appearing in real-time
**Solution**: Verify polling interval (default 5s) or check Socket.io connection

### Issue: 403 Permission Denied errors
**Solution**: Review permission matrix and ensure user roles are correctly assigned in database

---

## 📊 Future Enhancements

1. **File Attachments**: Enable document/image sharing
2. **Video/Audio Calls**: WebRTC integration
3. **Message Reactions**: Emoji responses
4. **Message Search**: Full-text search across conversations
5. **Archive/Delete**: Message lifecycle management
6. **Email Notifications**: SMTP integration for offline alerts
7. **Message Templates**: Quick reply templates for common queries
8. **AI Auto-Response**: Chatbot for FAQs
9. **Read Receipts**: Detailed delivery tracking
10. **Message Encryption**: End-to-end encryption for sensitive communications

---

## 📞 Support

For issues or questions about the messaging system:
1. Check this documentation
2. Review API endpoint responses for error details
3. Check server logs: `console.error` messages
4. Verify database schema matches migration file
5. Test with different user roles to isolate permission issues

---

**Version**: 2.0 (Enhanced with strict role-based permissions)  
**Last Updated**: 2024  
**Author**: EvalTrack Development Team
