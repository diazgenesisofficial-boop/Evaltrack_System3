# 🎉 EvalTrack - SYSTEM IS READY!

## ✅ What Was Fixed

1. **API_BASE_URL** - Now correctly set to `http://localhost:3000/api`
2. **Single Server Architecture** - Only run `server/index.js` on port 3000
3. **CORS Configuration** - Already configured for localhost:3000 and localhost:8080
4. **Frontend-Backend Connection** - All API calls point to port 3000

---

## 🚀 How to Start (SIMPLE!)

### **Just ONE command:**

```bash
cd c:\xampp\htdocs\Final_EvalTrack\server
node index.js
```

### **That's it! Everything runs on port 3000:**
- ✅ Frontend (HTML/CSS/JS)
- ✅ Backend API
- ✅ WebSocket
- ✅ File Uploads
- ✅ Authentication

---

## 🌐 Access Your Application

### **Main URL:**
```
http://localhost:3000
```

### **Direct Pages:**
```
Login:    http://localhost:3000/LoginPage/login.html
Student:  http://localhost:3000/StudentPage/student.html
Admin:    http://localhost:3000/AdminPage/admin.html
Program Head: http://localhost:3000/ProgramHeadPage/ProgramHead.html
```

---

## 📋 Pre-Start Checklist

Before running the server, make sure:

- [ ] **XAMPP MySQL is running**
- [ ] **Database `evaltrack_db` exists**
- [ ] **Migrations are run** (001, 002, 003, 004_professional_messaging)
- [ ] **Dependencies installed** (`npm install` in server folder)
- [ ] **Port 3000 is free** (not used by another app)

---

## 🧪 Quick Test

### **1. Start Server:**
```bash
cd c:\xampp\htdocs\Final_EvalTrack\server
node index.js
```

**Should see:**
```
✓ Groq AI initialized with X API keys
=== CORS CONFIGURATION ===
NODE_ENV: development
ALLOWED_ORIGINS: http://localhost:8080,http://127.0.0.1:8080
✓ Found frontend at: C:\xampp\htdocs\Final_EvalTrack\EvalTrack\Frontend
Frontend directory contents: [ 'LoginPage', 'StudentPage', 'AdminPage', ... ]
Server is running on port 3000
💓 Server Heartbeat: Active and Listening on Port 3000
```

### **2. Open Browser:**
```
http://localhost:3000/LoginPage/login.html
```

### **3. Check Console (F12):**
Should see:
```
🔌 API Base URL: http://localhost:3000/api
🔐 AuthManager initialized
✅ Messenger initialized successfully
```

---

## 🎯 System Architecture

```
┌──────────────────────────────────────┐
│  browser                             │
│  http://localhost:3000               │
└──────────┬───────────────────────────┘
           │
           │ HTTP Requests
           ↓
┌──────────────────────────────────────┐
│  server/index.js (Port 3000)         │
│  ┌────────────────────────────────┐  │
│  │  Static File Server            │  │
│  │  Serves: EvalTrack/Frontend/*  │  │
│  └────────────────────────────────┘  │
│  ┌────────────────────────────────┐  │
│  │  API Routes (/api/*)           │  │
│  │  - /api/auth/login             │  │
│  │  - /api/messages/*             │  │
│  │  - /api/messages/upload        │  │
│  └────────────────────────────────┘  │
│  ┌────────────────────────────────┐  │
│  │  WebSocket Server              │  │
│  │  Real-time messaging           │  │
│  └────────────────────────────────┘  │
│  ┌────────────────────────────────┐  │
│  │  MySQL Database                │  │
│  │  evaltrack_db                  │  │
│  └────────────────────────────────┘  │
└──────────────────────────────────────┘
```

---

## 📁 File Structure

```
Final_EvalTrack/
│
├── server/                          ← RUN THIS
│   ├── index.js                    ← Main server (Port 3000)
│   ├── .env                        ← Config (DB, PORT, etc.)
│   ├── controllers/                ← API logic
│   ├── routes/                     ← API routes
│   ├── services/                   ← Business logic
│   ├── middleware/                 ← Auth
│   ├── migrations/                 ← Database scripts
│   ├── socket/                     ← WebSocket
│   └── uploads/messages/           ← File uploads
│
└── EvalTrack/
    └── Frontend/                   ← Served by server
        ├── LoginPage/
        ├── StudentPage/
        ├── AdminPage/
        ├── ProgramHeadPage/
        ├── auth-manager.js
        ├── messenger.js
        └── messenger.css
```

---

## 🐛 Common Issues & Fixes

### **Issue: "Cannot connect to database"**

**Fix:**
1. Start MySQL in XAMPP Control Panel
2. Check `.env` has:
   ```
   DB_HOST=localhost
   DB_USER=root
   DB_PASSWORD=
   DB_NAME=evaltrack_db
   ```

### **Issue: "Frontend not found"**

**Fix:**
Server should show:
```
✓ Found frontend at: C:\xampp\htdocs\Final_EvalTrack\EvalTrack\Frontend
```

If not, check folder exists at that path.

### **Issue: "API_BASE_URL is not defined"**

**Status:** ✅ FIXED!

messenger.js now has:
```javascript
const API_BASE_URL = 'http://localhost:3000/api';
```

### **Issue: "Port 3000 already in use"**

**Fix:**
```bash
# Find process using port 3000
netstat -ano | findstr :3000

# Kill it (replace PID with actual number)
taskkill /PID <PID> /F

# Restart server
node index.js
```

### **Issue: "Authentication expired" loop**

**Fix:**
Open browser console (F12) and run:
```javascript
localStorage.clear();
sessionStorage.clear();
```
Then login again.

---

## 🎓 How to Use

### **Development Workflow:**

1. **Start XAMPP** (MySQL)
2. **Start Server:**
   ```bash
   cd c:\xampp\htdocs\Final_EvalTrack\server
   node index.js
   ```
3. **Open Browser:**
   ```
   http://localhost:3000
   ```
4. **Code & Test**
5. **Ctrl+C** to stop server
6. **Restart** to see changes

### **Auto-Restart (Optional):**

```bash
cd c:\xampp\htdocs\Final_EvalTrack\server
npm run dev
```

This auto-restarts when you change backend files.

---

## ✅ Verification Checklist

After starting server, verify:

- [ ] Server shows "running on port 3000"
- [ ] Can access `http://localhost:3000`
- [ ] Login page loads
- [ ] Console shows "🔌 API Base URL: http://localhost:3000/api"
- [ ] Can login successfully
- [ ] Can access student dashboard
- [ ] Messages tab loads contacts
- [ ] Can send messages
- [ ] Can upload files

---

## 📚 Documentation

| File | Purpose |
|------|---------|
| `QUICK_SETUP.md` | Complete setup guide |
| `PROFESSIONAL_MESSAGING_COMPLETE.md` | Messaging features |
| `AUTH_FIX_COMPLETE.md` | Authentication fixes |
| `MESSAGING_SYSTEM_DOCUMENTATION.md` | API documentation |

---

## 🎉 Ready to Go!

**Your system is now properly configured:**

✅ Frontend serves from port 3000  
✅ Backend API on port 3000  
✅ CORS configured correctly  
✅ API_BASE_URL set properly  
✅ No duplicate servers needed  
✅ Everything in one place  

---

## 🚀 Start Now!

```bash
cd c:\xampp\htdocs\Final_EvalTrack\server
node index.js
```

**Then open:** `http://localhost:3000`

**That's it! You're ready!** 🎊
