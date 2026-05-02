# 🚀 Messaging System Migration Guide

## 📋 Pre-Migration Checklist

Before applying the updates, ensure:
- [ ] Database backup is completed
- [ ] Current messaging system is working
- [ ] All users have assigned roles in database
- [ ] All users have `program` field populated (BSIT, BSEMC, etc.)
- [ ] Node.js server is stopped
- [ ] You have admin access to MySQL database

---

## 🔧 Step-by-Step Migration

### Step 1: Backup Current Database

```bash
# Export current database
mysqldump -u root -p evaltrack > evaltrack_backup_$(date +%Y%m%d).sql
```

**Windows (PowerShell):**
```powershell
mysqldump -u root -p evaltrack > evaltrack_backup_$(Get-Date -Format 'yyyyMMdd').sql
```

---

### Step 2: Run Database Migration

#### Option A: Using MySQL Command Line
```bash
mysql -u root -p evaltrack < server/migrations/003_messaging_system.sql
```

#### Option B: Using MySQL Workbench
1. Open MySQL Workbench
2. Connect to your database
3. Open `server/migrations/003_messaging_system.sql`
4. Execute the script (⚡ lightning bolt icon)

#### Option C: Using PHPMyAdmin
1. Open PHPMyAdmin (http://localhost/phpmyadmin)
2. Select `evaltrack` database
3. Click "SQL" tab
4. Copy and paste contents of `003_messaging_system.sql`
5. Click "Go"

---

### Step 3: Verify Migration

Run these queries to verify tables were created/updated:

```sql
-- Check messages table structure
DESCRIBE messages;

-- Verify new columns exist
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE 
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_NAME = 'messages' 
  AND TABLE_SCHEMA = 'evaltrack'
  AND COLUMN_NAME IN ('sender_role', 'recipient_role', 'message_type', 'read_status', 'broadcast_flag');

-- Check indexes
SHOW INDEX FROM messages;
```

**Expected Output:**
```
+----------------+-------------------------------------------+
| COLUMN_NAME    | DATA_TYPE                                 |
+----------------+-------------------------------------------+
| sender_role    | enum                                      |
| recipient_role | enum                                      |
| message_type   | enum                                      |
| read_status    | enum                                      |
| broadcast_flag | tinyint(1)                                |
+----------------+-------------------------------------------+
```

---

### Step 4: Update Node.js Dependencies

If not already installed, ensure you have required packages:

```bash
cd server
npm install jsonwebtoken bcryptjs mysql2 express socket.io
```

---

### Step 5: Verify Environment Variables

Check `server/.env` file has these variables:

```env
# Database
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=evaltrack
DB_PORT=3306

# JWT Authentication
JWT_SECRET=your-very-secure-secret-key-change-this
JWT_EXPIRES_IN=7d

# Server
PORT=3000
NODE_ENV=development
```

**⚠️ IMPORTANT**: Change `JWT_SECRET` to a strong, random string in production!

---

### Step 6: Start Server

```bash
cd server
npm start
```

**Expected Output:**
```
[Server] EvalTrack server running on port 3000
[Database] Connected to MySQL
[Messages] Table ready
```

---

### Step 7: Test Messaging System

#### Test 1: Login as Student
1. Open browser: `http://localhost:3000`
2. Login with student credentials
3. Navigate to Messages section
4. **Verify**: Contact list shows ONLY Program Head (own program) + Instructors
5. **Verify**: Dean is NOT in contact list

#### Test 2: Send Message as Student
1. Select Program Head from contacts
2. Send test message: "Hello, this is a test"
3. **Verify**: Message sends successfully (200 OK)
4. **Verify**: Message appears in chat

#### Test 3: Try to Message Dean (Should Fail)
1. Using Postman or browser console:
```javascript
fetch('http://localhost:3000/api/messages/send', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer YOUR_STUDENT_TOKEN'
  },
  body: JSON.stringify({
    recipient_id: 'DEAN_USER_ID',
    content: 'Trying to message dean'
  })
})
.then(res => res.json())
.then(data => console.log(data));
```

2. **Verify**: Returns 403 error with message:
```json
{
  "success": false,
  "message": "You do not have permission to message users with role: dean",
  "allowed_roles": ["program_head", "instructor"]
}
```

#### Test 4: Login as Program Head
1. Logout and login as Program Head
2. Navigate to Messages
3. **Verify**: Can see Dean, Instructors, and Students (own program)
4. Send message to Dean → Should succeed ✅

#### Test 5: Login as Dean
1. Logout and login as Dean
2. **Verify**: Can see all users
3. Test broadcast functionality
4. **Verify**: Can send to multiple recipients

---

## 🔍 Troubleshooting

### Issue 1: Table already exists error
**Solution**: The migration uses `CREATE TABLE IF NOT EXISTS`, so this is normal. If you need to rebuild:

```sql
DROP TABLE IF EXISTS messages;
DROP TABLE IF EXISTS message_attachments;
DROP TABLE IF EXISTS user_presence;
DROP TABLE IF EXISTS notifications;

-- Then re-run migration
source server/migrations/003_messaging_system.sql;
```

---

### Issue 2: Column already exists error
**Solution**: If upgrading from old schema, you may need to alter table instead:

```sql
-- Add missing columns manually
ALTER TABLE messages 
  ADD COLUMN sender_role ENUM('admin', 'dean', 'program_head', 'instructor', 'student') AFTER sender_id,
  ADD COLUMN recipient_role ENUM('admin', 'dean', 'program_head', 'instructor', 'student') AFTER recipient_id,
  ADD COLUMN message_type ENUM('direct', 'broadcast', 'announcement', 'system_notification') DEFAULT 'direct',
  ADD COLUMN read_status ENUM('unread', 'read', 'delivered') DEFAULT 'unread',
  ADD COLUMN broadcast_flag BOOLEAN DEFAULT FALSE;
```

---

### Issue 3: Students can still see Dean in contacts
**Cause**: User roles not properly set in database

**Solution**:
```sql
-- Verify user roles
SELECT id, name, role, program FROM users WHERE role = 'dean';

-- Fix incorrect roles
UPDATE users SET role = 'dean' WHERE id = 'DEAN_USER_ID';
```

---

### Issue 4: Permission denied for all messages
**Cause**: JWT token not containing role field

**Solution**: Check login endpoint returns correct token payload:
```javascript
// In your auth controller
const token = jwt.sign({
  id: user.id,
  role: user.role,  // ← MUST include this
  name: user.name,
  program: user.program
}, process.env.JWT_SECRET);
```

---

### Issue 5: Messages table empty after migration
**Cause**: Migration only creates structure, doesn't copy old data

**Solution**: If you had messages before, migrate them:

```sql
-- Copy old messages to new structure (if needed)
INSERT INTO messages (sender_id, sender_role, recipient_id, recipient_role, content, created_at)
SELECT 
  sender_id,
  (SELECT role FROM users WHERE id = m.sender_id) as sender_role,
  recipient_id,
  (SELECT role FROM users WHERE id = m.recipient_id) as recipient_role,
  content,
  created_at
FROM old_messages m;
```

---

## ✅ Post-Migration Verification

### Database Checks
```sql
-- Count messages
SELECT COUNT(*) as total_messages FROM messages;

-- Check message types distribution
SELECT message_type, COUNT(*) as count 
FROM messages 
GROUP BY message_type;

-- Verify role distribution
SELECT sender_role, COUNT(*) as count 
FROM messages 
GROUP BY sender_role;
```

### API Endpoint Checks
```bash
# Test contacts endpoint
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:3000/api/messages/contacts

# Test send message
curl -X POST \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"recipient_id":"USER_ID","content":"Test"}' \
  http://localhost:3000/api/messages/send
```

---

## 🔄 Rollback Plan (If Needed)

If something goes wrong, you can rollback:

### Step 1: Stop Server
```bash
# Press Ctrl+C in terminal
```

### Step 2: Restore Database
```bash
mysql -u root -p evaltrack < evaltrack_backup_YYYYMMDD.sql
```

### Step 3: Revert Code Changes
```bash
# If using Git
git checkout HEAD -- server/services/messageService.js
git checkout HEAD -- server/controllers/messageController.js
git checkout HEAD -- server/routes/messages.js
```

### Step 4: Restart Server
```bash
npm start
```

---

## 📊 Migration Validation Script

Save this as `validate_migration.js` in server folder:

```javascript
const mysql = require('mysql2/promise');
require('dotenv').config();

async function validateMigration() {
  const connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  });

  console.log('🔍 Validating messaging system migration...\n');

  // Check messages table
  const [columns] = await connection.query(`
    SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_NAME = 'messages' AND TABLE_SCHEMA = ?
    ORDER BY ORDINAL_POSITION
  `, [process.env.DB_NAME]);

  console.log('✅ Messages table columns:');
  columns.forEach(col => {
    console.log(`   - ${col.COLUMN_NAME} (${col.DATA_TYPE}) ${col.IS_NULLABLE === 'YES' ? 'NULL' : 'NOT NULL'}`);
  });

  // Check indexes
  const [indexes] = await connection.query('SHOW INDEX FROM messages');
  console.log(`\n✅ Indexes: ${indexes.length} found`);

  // Check users have roles
  const [users] = await connection.query(
    'SELECT COUNT(*) as count FROM users WHERE role IS NOT NULL'
  );
  console.log(`\n✅ Users with roles: ${users[0].count}`);

  // Check users have programs
  const [programs] = await connection.query(
    'SELECT COUNT(*) as count FROM users WHERE program IS NOT NULL AND program != ""'
  );
  console.log(`✅ Users with programs: ${programs[0].count}`);

  await connection.end();
  console.log('\n✅ Migration validation complete!');
}

validateMigration().catch(console.error);
```

**Run validation:**
```bash
node validate_migration.js
```

---

## 🎯 Success Criteria

Migration is successful when:
- ✅ Database tables created/updated without errors
- ✅ Server starts without errors
- ✅ Students see only Program Head + Instructors in contacts
- ✅ Students CANNOT message Dean (403 error)
- ✅ Program Heads can message Dean
- ✅ Dean can broadcast messages
- ✅ All API endpoints return correct responses
- ✅ Message permissions enforced at backend level

---

## 📞 Support

If you encounter issues:
1. Check server logs for error messages
2. Review `MESSAGING_SYSTEM_DOCUMENTATION.md`
3. Verify database schema matches migration file
4. Test with different user roles
5. Check JWT token contains role field

---

**Migration Guide v1.0** | Last Updated: 2024
