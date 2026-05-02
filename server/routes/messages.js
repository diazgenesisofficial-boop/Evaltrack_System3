const express = require('express');
const router = express.Router();
const messageController = require('../controllers/messageController');
const fileUploadController = require('../controllers/fileUploadController');
const { verifyToken } = require('../middleware/auth');

// Apply authentication to all message routes
router.use(verifyToken);

// Auto-create messages table on first use
let tableReady = false;

function ensureTable(db, cb) {
    if (tableReady) return cb();
    db.query(`
        CREATE TABLE IF NOT EXISTS messages (
            id INT AUTO_INCREMENT PRIMARY KEY,
            sender_id VARCHAR(100) NOT NULL,
            sender_role VARCHAR(50) NOT NULL,
            recipient_id VARCHAR(100) NULL,
            recipient_role VARCHAR(50) NULL,
            subject VARCHAR(255),
            content TEXT NOT NULL,
            message_type VARCHAR(50) DEFAULT 'direct',
            priority VARCHAR(20) DEFAULT 'normal',
            is_read BOOLEAN DEFAULT FALSE,
            read_at TIMESTAMP NULL,
            read_status VARCHAR(20) DEFAULT 'unread',
            parent_id INT NULL,
            broadcast_flag BOOLEAN DEFAULT FALSE,
            file_url VARCHAR(255) NULL,
            file_name VARCHAR(255) NULL,
            file_type VARCHAR(50) NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_msg_sender (sender_id),
            INDEX idx_msg_recipient (recipient_id),
            INDEX idx_msg_created (created_at),
            INDEX idx_msg_type (message_type),
            INDEX idx_broadcast (broadcast_flag)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `, (err) => {
        if (err) console.error('[Messages] Table create error:', err.message);
        else { tableReady = true; console.log('[Messages] Table ready'); }
        cb();
    });
}

// GET /api/messages/contacts
router.get('/contacts', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    const currentUserId = req.user.id;
    const currentRole = (req.user.role || '').toLowerCase();

    ensureTable(db, () => {
        messageController.getContacts(req, res);
    });
});

// GET /api/messages/unread/count
router.get('/unread/count', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        db.query(
            'SELECT COUNT(*) AS unread FROM messages WHERE recipient_id = ? AND is_read = FALSE',
            [req.user.id],
            (err, results) => {
                if (err) return res.status(500).json({ success: false, message: 'Server error' });
                res.json({ success: true, unread: results[0] ? results[0].unread : 0 });
            }
        );
    });
});

// POST /api/messages/send
router.post('/send', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        messageController.sendMessage(req, res);
    });
});

// POST /api/messages/broadcast
router.post('/broadcast', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        messageController.sendBroadcast(req, res);
    });
});

// GET /api/messages/:contactId  (MUST be last to avoid matching 'contacts', 'unread' etc.)
router.get('/:contactId', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        messageController.getMessages(req, res);
    });
});

// PUT /api/messages/:userId/read
router.put('/:userId/read', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        messageController.markAsRead(req, res);
    });
});

// PUT /api/messages/:messageId/edit
router.put('/:messageId/edit', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        messageController.editMessage(req, res);
    });
});

// DELETE /api/messages/:messageId
router.delete('/:messageId', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        messageController.deleteMessage(req, res);
    });
});

// File upload routes
router.post('/upload', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        fileUploadController.uploadFile(req, res);
    });
});

router.delete('/upload/:filename', (req, res) => {
    const db = req.app.locals.db;
    if (!db) return res.status(503).json({ success: false, message: 'Database not connected' });

    ensureTable(db, () => {
        fileUploadController.deleteFile(req, res);
    });
});

module.exports = router;
