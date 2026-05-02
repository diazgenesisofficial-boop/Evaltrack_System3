-- Migration: Add notification settings and enhance messaging system
-- Created: 2026-04-17

-- User notification settings
CREATE TABLE IF NOT EXISTS user_notification_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id VARCHAR(50) NOT NULL,
  email_notifications BOOLEAN DEFAULT TRUE,
  push_notifications BOOLEAN DEFAULT TRUE,
  message_notifications BOOLEAN DEFAULT TRUE,
  academic_alerts BOOLEAN DEFAULT TRUE,
  enrollment_notifications BOOLEAN DEFAULT TRUE,
  system_announcements BOOLEAN DEFAULT TRUE,
  digest_mode BOOLEAN DEFAULT FALSE,
  digest_frequency ENUM('daily', 'weekly') DEFAULT 'daily',
  quiet_hours_start TIME NULL,
  quiet_hours_end TIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_user_settings (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Message templates
CREATE TABLE IF NOT EXISTS message_templates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  subject VARCHAR(200) NULL,
  content TEXT NOT NULL,
  category ENUM('academic', 'administrative', 'announcement', 'reminder') DEFAULT 'academic',
  created_by VARCHAR(50) NOT NULL,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Intervention logs
CREATE TABLE IF NOT EXISTS intervention_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(50) NOT NULL,
  intervened_by VARCHAR(50) NOT NULL,
  intervention_type ENUM('meeting', 'message', 'referral', 'academic_plan', 'other') NOT NULL,
  description TEXT NOT NULL,
  outcome TEXT NULL,
  follow_up_date DATE NULL,
  status ENUM('pending', 'in_progress', 'completed', 'cancelled') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (intervened_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Student analytics cache (for performance)
CREATE TABLE IF NOT EXISTS student_analytics_cache (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(50) NOT NULL,
  risk_level VARCHAR(20) DEFAULT 'low',
  risk_trend ENUM('improving', 'stable', 'declining') DEFAULT 'stable',
  predicted_outcome VARCHAR(50) DEFAULT 'On Track',
  failed_subjects_count INT DEFAULT 0,
  last_activity TIMESTAMP NULL,
  gpa DECIMAL(3,2) NULL,
  completion_rate DECIMAL(5,2) NULL,
  cached_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY unique_student_cache (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Indexes for performance
CREATE INDEX idx_notifications_user_read ON notifications(user_id, is_read);
CREATE INDEX idx_notifications_type ON notifications(type);
CREATE INDEX idx_intervention_student ON intervention_logs(student_id);
CREATE INDEX idx_intervention_status ON intervention_logs(status);
CREATE INDEX idx_analytics_cache_risk ON student_analytics_cache(risk_level);

-- Insert default message templates
INSERT INTO message_templates (name, subject, content, category, created_by) VALUES
('Welcome New Student', 'Welcome to EvalTrack', 'Dear Student,\n\nWelcome to EvalTrack! We are excited to support your academic journey. Please don\'t hesitate to reach out if you need any assistance.\n\nBest regards,\nAcademic Team', 'administrative', 'system'),
('At Risk Warning', 'Academic Performance Alert', 'Dear Student,\n\nOur system has identified that you may be at risk academically. We encourage you to schedule a meeting with your adviser to discuss support options.\n\nBest regards,\nAcademic Team', 'academic', 'system'),
('Grade Update', 'Grade Posted', 'Dear Student,\n\nYour grade for {subject} has been posted. Please log in to view your complete academic record.\n\nBest regards,\nFaculty', 'academic', 'system'),
('Enrollment Confirmation', 'Enrollment Confirmed', 'Dear Student,\n\nYour enrollment for {semester} has been confirmed. You are enrolled in {subject_count} subjects.\n\nBest regards,\nRegistrar', 'administrative', 'system');
