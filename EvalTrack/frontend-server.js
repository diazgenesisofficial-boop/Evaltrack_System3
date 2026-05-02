/**
 * EvalTrack Frontend Server
 * ONLY serves static files (HTML, CSS, JS)
 * NO backend logic - that's in /server folder
 * 
 * Runs on: http://localhost:8080
 */

const express = require('express');
const path = require('path');
const cors = require('cors');
const fs = require('fs');

// Load shared backend .env without requiring dotenv package
function loadEnvFile(filePath) {
    if (!fs.existsSync(filePath)) return;
    const raw = fs.readFileSync(filePath, 'utf8');
    raw.split(/\r?\n/).forEach((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const idx = trimmed.indexOf('=');
        if (idx <= 0) return;
        const key = trimmed.slice(0, idx).trim();
        let value = trimmed.slice(idx + 1).trim();
        if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
        }
        if (!process.env[key]) process.env[key] = value;
    });
}

loadEnvFile(path.join(__dirname, '..', 'server', '.env'));
loadEnvFile(path.join(__dirname, '.env'));

const app = express();
const PORT = Number(process.env.FRONTEND_PORT || 8080);
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN || `http://localhost:${PORT}`;
const API_BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000/api';
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '';
const SUPABASE_PUBLISHABLE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  '';

// Enable CORS for API calls to backend (port 3000)
app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));

// Runtime public config for browser clients (deployment-friendly)
app.get('/config.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    res.send(
        `window.__APP_CONFIG__ = ${JSON.stringify({
            API_BASE_URL,
            FRONTEND_ORIGIN,
            SUPABASE_URL,
            SUPABASE_PUBLISHABLE_KEY
        })};`
    );
});

// Serve static files from Frontend directory
app.use(express.static(path.join(__dirname, 'Frontend')));

// Serve specific page directories
app.get('/LoginPage/:file', (req, res) => {
    const filePath = path.join(__dirname, 'Frontend', 'LoginPage', req.params.file);
    res.sendFile(filePath);
});

app.get('/StudentPage/:file', (req, res) => {
    const filePath = path.join(__dirname, 'Frontend', 'StudentPage', req.params.file);
    res.sendFile(filePath);
});

app.get('/AdminPage/:file', (req, res) => {
    const filePath = path.join(__dirname, 'Frontend', 'AdminPage', req.params.file);
    res.sendFile(filePath);
});

app.get('/ProgramHeadPage/:file', (req, res) => {
    const filePath = path.join(__dirname, 'Frontend', 'ProgramHeadPage', req.params.file);
    res.sendFile(filePath);
});

app.get('/RegisterPage/:file', (req, res) => {
    const filePath = path.join(__dirname, 'Frontend', 'RegisterPage', req.params.file);
    res.sendFile(filePath);
});

// Root route - serve index.html
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'Frontend', 'index.html'));
});

// No catch-all route needed - static middleware handles it

// Start server
app.listen(PORT, () => {
    console.log('╔══════════════════════════════════════════════════════╗');
    console.log('║                                                      ║');
    console.log('║   🎨 EvalTrack Frontend Server                       ║');
    console.log('║                                                      ║');
    console.log('║   Running on: http://localhost:' + PORT + '              ║');
    console.log('║                                                      ║');
    console.log('║   📁 Serving: Frontend/                              ║');
    console.log('║   🔌 Backend: http://localhost:3000/api              ║');
    console.log('║                                                      ║');
    console.log('╚══════════════════════════════════════════════════════╝');
    console.log('');
    console.log('📝 Access URLs:');
    console.log('   • Login:    http://localhost:' + PORT + '/LoginPage/login.html');
    console.log('   • Student:  http://localhost:' + PORT + '/StudentPage/student.html');
    console.log('   • Admin:    http://localhost:' + PORT + '/AdminPage/admin.html');
    console.log('   • Program Head: http://localhost:' + PORT + '/ProgramHeadPage/ProgramHead.html');
    console.log('');
    console.log('⚙️  Runtime Config:');
    console.log('   • API_BASE_URL:', API_BASE_URL);
    console.log('   • SUPABASE_URL:', SUPABASE_URL ? 'configured' : 'missing');
    console.log('   • SUPABASE_PUBLISHABLE_KEY:', SUPABASE_PUBLISHABLE_KEY ? 'configured' : 'missing');
    console.log('');
    console.log('⚠️  NOTE: Backend must be running and reachable from API_BASE_URL');
    console.log('');
});
