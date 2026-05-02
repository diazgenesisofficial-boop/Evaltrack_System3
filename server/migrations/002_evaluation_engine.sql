-- Migration: AI Evaluation Engine Tables
-- Adds audit logging and AI report caching for the evaluation system

-- Audit logs for evaluations
CREATE TABLE IF NOT EXISTS evaluation_audit (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(50) NOT NULL,
  evaluated_by VARCHAR(50) NOT NULL,
  evaluation_data JSON,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_student (student_id),
  INDEX idx_evaluator (evaluated_by),
  INDEX idx_created (created_at)
);

-- AI evaluation reports cache
CREATE TABLE IF NOT EXISTS ai_evaluation_reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(50) NOT NULL,
  report_data JSON NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_student (student_id),
  INDEX idx_created (created_at)
);

-- Student standing history tracking
CREATE TABLE IF NOT EXISTS student_standing_history (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(50) NOT NULL,
  standing VARCHAR(50) NOT NULL,
  average_grade DECIMAL(5,2),
  risk_level VARCHAR(20),
  evaluated_by VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_student (student_id),
  INDEX idx_created (created_at)
);

-- Enrollment recommendations
CREATE TABLE IF NOT EXISTS enrollment_recommendations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(50) NOT NULL,
  term VARCHAR(50) NOT NULL,
  recommended_subjects JSON,
  recommended_units INT,
  rationale TEXT,
  ai_generated BOOLEAN DEFAULT FALSE,
  approved_by VARCHAR(50),
  approved_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_student (student_id),
  INDEX idx_term (term)
);

-- Add indexes to existing tables for better performance
ALTER TABLE student_grades ADD INDEX IF NOT EXISTS idx_grade_status (grade_status);
ALTER TABLE student_grades ADD INDEX IF NOT EXISTS idx_term (term);

-- Update courses table to ensure prerequisites column exists
ALTER TABLE courses MODIFY COLUMN prerequisites TEXT;

-- Add course_type column if not exists
SET @exist := (SELECT COUNT(*) FROM information_schema.columns 
  WHERE table_name = 'courses' AND column_name = 'course_type' AND table_schema = DATABASE());

SET @sqlstmt := IF(@exist = 0, 'ALTER TABLE courses ADD COLUMN course_type VARCHAR(50)', 'SELECT "Column already exists"');
PREPARE stmt FROM @sqlstmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Insert migration record
CREATE TABLE IF NOT EXISTS schema_migrations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  version VARCHAR(50) NOT NULL,
  applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_version (version)
);

INSERT INTO schema_migrations (version) VALUES ('002_evaluation_engine')
ON DUPLICATE KEY UPDATE applied_at = CURRENT_TIMESTAMP;
