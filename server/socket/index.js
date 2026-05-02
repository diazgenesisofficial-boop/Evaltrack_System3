/**
 * Socket.io Server Initialization
 * Sets up WebSocket server with authentication and handlers
 */
const { Server } = require('socket.io');
const { socketAuthMiddleware } = require('./middleware/auth');
const { initializeMessageHandler } = require('./handlers/messageHandler');

let io = null;

function initializeSocketServer(httpServer, db) {
  const isProduction = process.env.NODE_ENV === 'production';
  const defaultOrigins = [
    'http://localhost:3000', 
    'http://localhost:3001', 
    'http://localhost:8080',
    'http://localhost:5173',
    'http://127.0.0.1:3000', 
    'http://127.0.0.1:3001', 
    'http://127.0.0.1:8080',
    'http://127.0.0.1:5173',
    'http://localhost', 
    'http://127.0.0.1',
    'https://evaltrack-system.onrender.com',
    'https://evaltrack-system.netlify.app'
  ];
  
  let allowedOrigins = isProduction 
    ? (process.env.ALLOWED_ORIGINS 
        ? [...defaultOrigins, ...process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim().replace(/\/$/, ''))]
        : defaultOrigins)
    : defaultOrigins;

  io = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      methods: ["GET", "POST"],
      credentials: true
    },
    transports: ['websocket', 'polling']
  });

  // Set global reference for controllers
  global.socketIO = io;

  // Apply authentication middleware
  io.use(socketAuthMiddleware);

  // Handle connections
  io.on('connection', (socket) => {
    console.log(`User connected: ${socket.userName} (${socket.userRole}) - ${socket.id}`);

    // Initialize message handler for this socket
    initializeMessageHandler(io, socket, db);
  });

  console.log('Socket.io server initialized');
  return io;
}

function getIO() {
  if (!io) {
    throw new Error('Socket.io not initialized');
  }
  return io;
}

module.exports = {
  initializeSocketServer,
  getIO
};
