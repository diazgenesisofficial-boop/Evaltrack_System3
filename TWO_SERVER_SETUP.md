# 🚀 EvalTrack - Two Server Setup

## 📋 Architecture

```
┌──────────────────────────┐         ┌──────────────────────────┐
│  FRONTEND SERVER         │         │  BACKEND SERVER          │
│  (EvalTrack folder)      │         │  (server folder)         │
│                          │         │                          │
│  Port: 8080              │◄───────►│  Port: 3000              │
│                          │  HTTP   │                          │
│  Serves:                 │  API    │  Handles:                │
│  - HTML pages            │ Calls   │  - Authentication        │
│  - CSS files             │         │  - Database              │
│  - JavaScript files      │         │  - File uploads          │
│  - Static assets         │         │  - WebSocket             │
└──────────────────────────┘         └──────────────────────────┘
```

---

## ✅ Setup Instructions

### **Step 1: Install Frontend Dependencies**

```bash
cd c:\xampp\htdocs\Final_EvalTrack\EvalTrack
npm install
```

**Installs only:**
- `express` (static file server)
- `cors` (allow API calls to backend)

---

### **Step 2: Install Backend Dependencies**

```bash
cd c:\xampp\htdocs\Final_EvalTrack\server
npm install
```

**Installs all backend packages:**
- `express`, `mysql2`, `bcryptjs`, `jsonwebtoken`, `socket.io`, etc.

---

### **Step 3: Start Both Servers**

#### **Terminal 1 - Frontend (Port 8080):**
```bash
cd c:\xampp\htdocs\Final_EvalTrack\EvalTrack
npm run dev
```

**Output:**
```
╔══════════════════════════════════════════════════════╗
║                                                      ║
║   🎨 EvalTrack Frontend Server                       ║
║                                                      ║
║   Running on: http://localhost:8080                  ║
║                                                      ║
║   📁 Serving: Frontend/                              ║
║   🔌 Backend: http://localhost:3000/api              ║
║                                                      ║
╚══════════════════════════════════════════════════════╝

📝 Access URLs:
   • Login:    http://localhost:8080/LoginPage/login.html
   • Student:  http://localhost:8080/StudentPage/student.html
   • Admin:    http://localhost:8080/AdminPage/admin.html
   • Program Head: http://localhost:8080/ProgramHeadPage/ProgramHead.html

⚠️  NOTE: Backend must be running on port 3000!
   Start backend: cd server && node index.js
```

#### **Terminal 2 - Backend (Port 3000):**
```bash
cd c:\xampp\htdocs\Final_EvalTrack\server
node index.js
```

**Output:**
```
✓ Groq AI initialized with X API keys
=== CORS CONFIGURATION ===
NODE_ENV: development
ALLOWED_ORIGINS: http://localhost:8080,http://127.0.0.1:8080
✓ Found frontend at: C:\xampp\htdocs\Final_EvalTrack\EvalTrack\Frontend
Server is running on port 3000
💓 Server Heartbeat: Active and Listening on Port 3000
```

---

## 🌐 Access URLs

### **Frontend (Port 8080):**
| Page | URL |
|------|-----|
| Home | `http://localhost:8080` |
| Login | `http://localhost:8080/LoginPage/login.html` |
| Student Dashboard | `http://localhost:8080/StudentPage/student.html` |
| Admin Dashboard | `http://localhost:8080/AdminPage/admin.html` |
| Program Head | `http://localhost:8080/ProgramHeadPage/ProgramHead.html` |

### **Backend API (Port 3000):**
| API | URL |
|-----|-----|
| Login API | `http://localhost:3000/api/auth/login` |
| Messages | `http://localhost:3000/api/messages/*` |
| File Upload | `http://localhost:3000/api/messages/upload` |
| Curriculum | `http://localhost:3000/api/curriculum/*` |

---

## 📁 Project Structure

```
Final_EvalTrack/
│
├── EvalTrack/                      ← FRONTEND (Port 8080)
│   ├── frontend-server.js         ← Simple static file server
│   ├── package.json               ← Only express + cors
│   └── Frontend/                  ← HTML/CSS/JS files
│       ├── LoginPage/
│       ├── StudentPage/
│       ├── AdminPage/
│       ├── ProgramHeadPage/
│       ├── auth-manager.js
│       ├── messenger.js
│       └── messenger.css
│
└── server/                         ← BACKEND (Port 3000)
    ├── index.js                   ← Full backend server
    ├── .env                       ← Database config
    ├── package.json               ← All backend dependencies
    ├── controllers/               ← API controllers
    ├── routes/                    ← API routes
    ├── services/                  ← Business logic
    ├── middleware/                ← Auth middleware
    ├── migrations/                ← Database scripts
    ├── socket/                    ← WebSocket
    └── uploads/messages/          ← File uploads
```

---

## 🔄 How It Works

### **User Visits Frontend:**
```
Browser → http://localhost:8080
   ↓
Frontend Server (EvalTrack)
   ↓
Serves HTML/CSS/JS files
   ↓
Browser renders page
```

### **Frontend Calls Backend API:**
```
Browser JavaScript
   ↓
fetch('http://localhost:3000/api/auth/login')
   ↓
Backend Server (server)
   ↓
Processes request → Database
   ↓
Returns JSON response
   ↓
Browser receives data
```

---

## 🎯 Development Workflow

### **1. Start Both Servers:**

**Terminal 1:**
```bash
cd EvalTrack
npm run dev
```

**Terminal 2:**
```bash
cd server
node index.js
```

### **2. Develop:**
- Edit frontend files in `EvalTrack/Frontend/`
- Edit backend files in `server/`
- Frontend auto-restarts on file changes (`--watch`)
- Backend requires manual restart (or use `nodemon`)

### **3. Stop Servers:**
- Press `Ctrl+C` in each terminal

---

## 🐛 Troubleshooting

### **Issue: Frontend can't connect to backend**

**Check:**
1. Backend is running on port 3000
2. API_BASE_URL in frontend files points to `http://localhost:3000/api`
3. CORS is enabled in backend (`.env` has `ALLOWED_ORIGINS`)

**Verify in browser console (F12):**
```javascript
console.log(API_BASE_URL);
// Should show: http://localhost:3000/api
```

### **Issue: Port already in use**

**Fix:**
```bash
# Windows - Find process on port
netstat -ano | findstr :8080   # For frontend
netstat -ano | findstr :3000   # For backend

# Kill process (replace PID)
taskkill /PID <PID> /F
```

### **Issue: "Cannot find module 'express'"**

**Fix:**
```bash
# In EvalTrack folder
cd EvalTrack
npm install
```

### **Issue: Database connection error**

**Fix:**
1. Start XAMPP MySQL
2. Check `server/.env` has correct DB credentials
3. Verify database `evaltrack_db` exists

---

## 📝 Important Notes

### **Frontend Server (EvalTrack):**
- ✅ ONLY serves static files
- ✅ NO database connection
- ✅ NO authentication logic
- ✅ NO API endpoints
- ✅ Lightweight (only express + cors)

### **Backend Server (server):**
- ✅ Full API functionality
- ✅ Database operations
- ✅ Authentication & JWT
- ✅ File uploads
- ✅ WebSocket support
- ✅ All business logic

---

## 🧪 Testing

### **1. Test Frontend Server:**
```bash
cd EvalTrack
npm run dev
```

Open: `http://localhost:8080`

Should see: Login page or index

### **2. Test Backend Server:**
```bash
cd server
node index.js
```

Test API in browser:
```
http://localhost:3000/api/auth/login
```

Should return: JSON error (no POST data)

### **3. Test Both Together:**
1. Start both servers
2. Open `http://localhost:8080/LoginPage/login.html`
3. Try to login
4. Check browser console (F12) for API calls
5. Should successfully call `http://localhost:3000/api/auth/login`

---

## 🎓 Commands Summary

| Action | Command |
|--------|---------|
| **Start Frontend** | `cd EvalTrack && npm run dev` |
| **Start Backend** | `cd server && node index.js` |
| **Install Frontend Deps** | `cd EvalTrack && npm install` |
| **Install Backend Deps** | `cd server && npm install` |
| **Stop Server** | `Ctrl+C` in terminal |

---

## 🎉 Quick Start

### **Terminal 1:**
```bash
cd c:\xampp\htdocs\Final_EvalTrack\EvalTrack
npm run dev
```

### **Terminal 2:**
```bash
cd c:\xampp\htdocs\Final_EvalTrack\server
node index.js
```

### **Browser:**
```
http://localhost:8080
```

---

## ✅ Verification Checklist

- [ ] Frontend runs on port 8080
- [ ] Backend runs on port 3000
- [ ] Frontend serves HTML pages
- [ ] Backend API responds
- [ ] Frontend can call backend API
- [ ] Login works
- [ ] Messaging works
- [ ] File uploads work

---

**Your system is now properly separated!** 🎊

- **Frontend:** `cd EvalTrack && npm run dev` (Port 8080)
- **Backend:** `cd server && node index.js` (Port 3000)
