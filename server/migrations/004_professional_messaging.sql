-- ========================================
-- PROFESSIONAL MESSAGING SYSTEM SCHEMA
-- WhatsApp/Messenger-style features
-- ========================================

USE evaltrack;

-- Enhanced Messages Table
CREATE TABLE IF NOT EXISTS messages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_uuid VARCHAR(36) UNIQUE NOT NULL,  -- Unique message ID
    sender_id VARCHAR(50) NOT NULL,
    sender_role ENUM('student', 'instructor', 'program_head', 'dean', 'admin') NOT NULL,
    recipient_id VARCHAR(50) NOT NULL,
    recipient_role ENUM('student', 'instructor', 'program_head', 'dean', 'admin') NOT NULL,
    
    -- Message Content
    content TEXT NOT NULL,
    message_type ENUM('text', 'image', 'file', 'system', 'announcement') DEFAULT 'text',
    file_url VARCHAR(500) NULL,
    file_name VARCHAR(255) NULL,
    
    -- Message Status
    is_delivered BOOLEAN DEFAULT FALSE,
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP NULL,
    delivered_at TIMESTAMP NULL,
    
    -- Message Features
    is_edited BOOLEAN DEFAULT FALSE,
    edited_at TIMESTAMP NULL,
    is_deleted BOOLEAN DEFAULT FALSE,
    deleted_at TIMESTAMP NULL,
    parent_id INT NULL,  -- For replies
    is_pinned BOOLEAN DEFAULT FALSE,
    
    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    -- Indexes for performance
    INDEX idx_sender (sender_id),
    INDEX idx_recipient (recipient_id),
    INDEX idx_created (created_at),
    INDEX idx_message_type (message_type),
    INDEX idx_is_read (is_read),
    INDEX idx_is_delivered (is_delivered),
    INDEX idx_conversation (sender_id, recipient_id, created_at),
    
    FOREIGN KEY (parent_id) REFERENCES messages(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- User Online Status & Presence
CREATE TABLE IF NOT EXISTS user_presence (
    user_id VARCHAR(50) PRIMARY KEY,
    status ENUM('online', 'offline', 'away', 'busy') DEFAULT 'offline',
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_typing BOOLEAN DEFAULT FALSE,
    typing_in_conversation VARCHAR(50) NULL,  -- user_id of who they're typing to
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_status (status),
    INDEX idx_last_seen (last_seen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Message Reactions (like Discord/Facebook)
CREATE TABLE IF NOT EXISTS message_reactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_id INT NOT NULL,
    user_id VARCHAR(50) NOT NULL,
    reaction ENUM('👍', '❤️', '😂', '😮', '😢', '🔥') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE KEY unique_reaction (message_id, user_id, reaction),
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- User Blocked List
CREATE TABLE IF NOT EXISTS user_blocks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    blocker_id VARCHAR(50) NOT NULL,
    blocked_id VARCHAR(50) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    UNIQUE KEY unique_block (blocker_id, blocked_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Message Attachments (for files/images)
CREATE TABLE IF NOT EXISTS message_attachments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    message_id INT NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size INT NOT NULL,
    file_type VARCHAR(100) NOT NULL,  -- image/jpeg, application/pdf, etc.
    thumbnail_path VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_message (message_id),
    FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Notification Settings
CREATE TABLE IF NOT EXISTS notification_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id VARCHAR(50) NOT NULL,
    setting_key VARCHAR(100) NOT NULL,
    setting_value VARCHAR(100) DEFAULT 'true',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    UNIQUE KEY unique_setting (user_id, setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert default notification settings for all users
INSERT IGNORE INTO notification_settings (user_id, setting_key, setting_value)
SELECT id, 'message_notifications', 'true' FROM users
UNION ALL
SELECT id, 'sound_enabled', 'true' FROM users
UNION ALL
SELECT id, 'desktop_notifications', 'true' FROM users;

-- ========================================
-- SAMPLE DATA (for testing)
-- ========================================

-- Add sample users if not exists
INSERT IGNORE INTO users (id, name, email, password, role, program, status) VALUES
('student001', 'John Student', 'john@student.edu', 'password123', 'student', 'BSIT', 'Active'),
('student002', 'Jane Student', 'jane@student.edu', 'password123', 'student', 'BSIT', 'Active'),
('instructor001', 'Prof. Smith', 'smith@school.edu', 'password123', 'instructor', 'BSIT', 'Active'),
('instructor002', 'Prof. Johnson', 'johnson@school.edu', 'password123', 'instructor', 'BSIT', 'Active'),
('ph001', 'Dr. Williams', 'williams@school.edu', 'password123', 'program_head', 'BSIT', 'Active'),
('dean001', 'Dean Garcia', 'garcia@school.edu', 'password123', 'dean', 'BSIT', 'Active'),
('admin001', 'Admin User', 'admin@school.edu', 'password123', 'admin', 'BSIT', 'Active');

-- Initialize presence for all users
INSERT IGNORE INTO user_presence (user_id, status)
SELECT id, 'offline' FROM users;

-- ========================================
-- USEFUL QUERIES
-- ========================================

-- Get conversation between two users
-- SELECT * FROM messages 
-- WHERE (sender_id = 'user1' AND recipient_id = 'user2') 
--    OR (sender_id = 'user2' AND recipient_id = 'user1')
-- ORDER BY created_at ASC;

-- Get all conversations for a user
-- SELECT DISTINCT 
--     CASE WHEN sender_id = 'user1' THEN recipient_id ELSE sender_id END as contact_id,
--     MAX(created_at) as last_message_time
-- FROM messages
-- WHERE sender_id = 'user1' OR recipient_id = 'user1'
-- GROUP BY contact_id
-- ORDER BY last_message_time DESC;

-- Get unread count
-- SELECT COUNT(*) as unread_count 
-- FROM messages 
-- WHERE recipient_id = 'user1' AND is_read = FALSE;

-- Mark messages as read
-- UPDATE messages 
-- SET is_read = TRUE, read_at = NOW()
-- WHERE recipient_id = 'user1' AND sender_id = 'user2' AND is_read = FALSE;
