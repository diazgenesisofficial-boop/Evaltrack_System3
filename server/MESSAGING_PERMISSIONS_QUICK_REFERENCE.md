# 🎯 Messaging Permissions - Quick Reference

## 📌 Role Permission Matrix

| Sender ↓ / Recipient → | Student | Instructor | Program Head | Dean | Admin |
|------------------------|---------|------------|--------------|------|-------|
| **Student**            | ❌      | ✅         | ✅ (own)     | ❌   | ❌    |
| **Instructor**         | ✅      | ❌         | ✅           | ✅   | ❌    |
| **Program Head**       | ✅ (own)| ✅         | ❌           | ✅   | ❌    |
| **Dean**               | ✅      | ✅         | ✅           | ❌   | ✅    |
| **Admin**              | ✅      | ✅         | ✅           | ✅   | ❌    |

---

## 🎓 Student Permissions

### ✅ CAN Message:
- **Program Head** (ONLY from their own program/department)
- **Instructors** (any instructor)

### ❌ CANNOT Message:
- Dean
- Admin
- Other Students

### Example:
```
Student (BSIT program) can message:
✅ Dr. Smith - Program Head (BSIT)
✅ Prof. Johnson - Instructor
✅ Prof. Williams - Instructor

Student (BSIT program) CANNOT message:
❌ Dr. Brown - Program Head (BSEMC) - Different program
❌ Dean Garcia - Dean
❌ Admin - Administrator
❌ John Doe - Another Student
```

---

## 🧑‍💼 Program Head Permissions

### ✅ CAN Message:
- **Dean**
- **Instructors** (any)
- **Students** (ONLY from their own program)

### ❌ CANNOT Message:
- Other Program Heads
- Admin

### Example:
```
Program Head (BSIT) can message:
✅ Dean Garcia - Dean
✅ Prof. Johnson - Instructor
✅ All BSIT Students

Program Head (BSIT) CANNOT message:
❌ Dr. Brown - Program Head (BSEMC)
❌ Admin - Administrator
❌ BSEMC Students - Different program
```

---

## 🏛️ Dean Permissions

### ✅ CAN Message:
- **Program Heads** (all programs)
- **Instructors** (all)
- **Students** (all)
- **Admin**
- **Broadcast** to all users

### ❌ CANNOT Message:
- (No restrictions - can message everyone except self)

### Example:
```
Dean can message:
✅ All Program Heads
✅ All Instructors
✅ All Students
✅ Admin
✅ Send system-wide broadcasts
```

---

## 👨‍💼 Admin Permissions

### ✅ CAN Message:
- **Everyone** (Dean, Program Heads, Instructors, Students)
- **Broadcast** to all users
- **System notifications**

### ❌ CANNOT Message:
- (No restrictions - full access)

---

## 🔐 Security Rules

### Rule 1: Program Isolation
Students and Program Heads can only interact with users in their **own program**.

```sql
-- Student sees only their Program Head
WHERE role = 'program_head' 
  AND program = (SELECT program FROM users WHERE id = <student_id>)
```

### Rule 2: Role Verification
Backend **ALWAYS** verifies recipient role from database, never trusts client input.

```javascript
// BAD - Trusts client
const role = req.body.recipient_role;

// GOOD - Verifies from database
const [user] = await db.query('SELECT role FROM users WHERE id = ?', [id]);
const role = user.role;
```

### Rule 3: Permission Check
Every message send request validates permissions before saving.

```javascript
if (!canSendMessage(senderRole, recipientRole)) {
  return res.status(403).json({ error: 'Permission denied' });
}
```

---

## 🚫 Common Blocked Scenarios

### ❌ Student → Dean
```json
Request: POST /api/messages/send
Body: { recipient_id: "dean001", content: "Hello" }

Response: 403 Forbidden
{
  "success": false,
  "message": "You do not have permission to message users with role: dean",
  "allowed_roles": ["program_head", "instructor"]
}
```

### ❌ Student → Other Program's Students
```
Not possible - other students don't appear in contact list
```

### ❌ Program Head → Other Program's Students
```
Blocked by program filter in database query
```

### ❌ Role Spoofing
```json
Request: POST /api/messages/send
Body: { 
  recipient_id: "dean001", 
  recipient_role: "instructor"  // Trying to spoof
}

Result: Backend ignores client role, verifies from database → 403 Error
```

---

## ✅ Allowed Message Flows

### Flow 1: Student asks Program Head
```
Student → Program Head (same program) → Reply → Student
✅ Allowed
```

### Flow 2: Program Head escalates to Dean
```
Student → Program Head → Dean → Program Head → Student
✅ Allowed
```

### Flow 3: Dean announces to all
```
Dean → Broadcast → All Program Heads → Forward to Students
✅ Allowed
```

### Flow 4: Instructor messages Student
```
Instructor → Student (any program) → Reply → Instructor
✅ Allowed
```

---

## 📊 Contact List Filtering

### What Each Role Sees in Contacts

**Student sees:**
- Program Head (own program only)
- Instructors (all)

**Program Head sees:**
- Dean
- Instructors (all)
- Students (own program only)

**Dean sees:**
- Program Heads (all)
- Instructors (all)
- Students (all)
- Admin

**Admin sees:**
- Everyone

---

## 🔧 API Error Responses

### 403 - Permission Denied
```json
{
  "success": false,
  "message": "You do not have permission to message users with role: dean",
  "allowed_roles": ["program_head", "instructor"]
}
```

### 404 - User Not Found
```json
{
  "success": false,
  "message": "Recipient not found"
}
```

### 400 - Bad Request
```json
{
  "success": false,
  "message": "Recipient ID and content are required"
}
```

### 401 - Unauthorized
```json
{
  "error": "Access denied. No token provided."
}
```

---

## 💡 Implementation Tips

### For Frontend Developers:
1. Always handle 403 errors gracefully
2. Show user-friendly messages based on `allowed_roles`
3. Disable message button if no valid contacts
4. Display role badge next to contact names

### For Backend Developers:
1. Never trust `recipient_role` from request body
2. Always query database for actual recipient role
3. Log permission violations for auditing
4. Use parameterized queries to prevent SQL injection

### For Database Administrators:
1. Ensure `program` field is populated for all users
2. Run migration script before deployment
3. Index role and program fields for performance
4. Regular backups of messages table

---

## 🎯 Testing Checklist

- [ ] Student can message own Program Head
- [ ] Student can message Instructors
- [ ] Student CANNOT message Dean
- [ ] Student CANNOT message other Students
- [ ] Student only sees own Program Head in contacts
- [ ] Program Head can message Dean
- [ ] Program Head can message own Students
- [ ] Program Head CANNOT message other program's Students
- [ ] Dean can message all Program Heads
- [ ] Dean can broadcast to all users
- [ ] Admin can message everyone
- [ ] Invalid token returns 401
- [ ] Missing fields return 400
- [ ] Permission violation returns 403

---

**Quick Reference v1.0** | For detailed documentation, see `MESSAGING_SYSTEM_DOCUMENTATION.md`
