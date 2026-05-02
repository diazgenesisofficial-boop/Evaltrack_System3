-- Migration: Messaging System Tables (Enhanced)
-- Adds role-based messaging with strict permissions, attachments, and user presence

-- Messages table (enhanced with broadcast support, edit/delete, and read_status)
CREATE TABLE IF NOT EXISTS messages (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sender_id VARCHAR(50) NOT NULL,
  sender_role ENUM('admin', 'dean', 'program_head', 'instructor', 'student') NOT NULL,
  recipient_id VARCHAR(50) NULL,
  recipient_role ENUM('admin', 'dean', 'program_head', 'instructor', 'student') NULL,
  subject VARCHAR(255),
  content TEXT NOT NULL,
  message_type ENUM('direct', 'broadcast', 'announcement', 'system_notification') DEFAULT 'direct',
  priority ENUM('low', 'normal', 'high', 'urgent') DEFAULT 'normal',
  is_read BOOLEAN DEFAULT FALSE,
  read_at TIMESTAMP NULL,
  read_status ENUM('unread', 'read', 'delivered') DEFAULT 'unread',
  is_edited BOOLEAN DEFAULT FALSE,
  edited_at TIMESTAMP NULL,
  is_deleted BOOLEAN DEFAULT FALSE,
  deleted_at TIMESTAMP NULL,
  parent_id INT NULL,
  broadcast_flag BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sender (sender_id),
  INDEX idx_recipient (recipient_id),
  INDEX idx_created (created_at),
  INDEX idx_message_type (message_type),
  INDEX idx_priority (priority),
  INDEX idx_is_read (is_read),
  INDEX idx_broadcast (broadcast_flag),
  INDEX idx_is_deleted (is_deleted),
  FOREIGN KEY (parent_id) REFERENCES messages(id) ON DELETE SET NULL
);

-- Message attachments
CREATE TABLE IF NOT EXISTS message_attachments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message_id INT NOT NULL,
  file_name VARCHAR(255),
  file_path VARCHAR(500),
  file_size INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_message (message_id),
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

-- User presence/status
CREATE TABLE IF NOT EXISTS user_presence (
  user_id VARCHAR(50) PRIMARY KEY,
  status ENUM('online', 'away', 'offline') DEFAULT 'offline',
  last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Message read receipts (for group messages)
CREATE TABLE IF NOT EXISTS message_read_receipts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  message_id INT NOT NULL,
  user_id VARCHAR(50) NOT NULL,
  read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_read (message_id, user_id),
  FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE CASCADE
);

-- Notifications table
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  type ENUM('message', 'announcement', 'evaluation', 'enrollment') NOT NULL,
  title VARCHAR(255),
  content TEXT,
  reference_id VARCHAR(50),
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user (user_id),
  INDEX idx_type (type),
  INDEX idx_read (is_read)
);

-- Insert migration record
INSERT INTO schema_migrations (version) VALUES ('003_messaging_system')
ON DUPLICATE KEY UPDATE applied_at = CURRENT_TIMESTAMP;
