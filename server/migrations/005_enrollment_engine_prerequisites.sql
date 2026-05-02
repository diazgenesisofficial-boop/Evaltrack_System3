-- Migration: 005 Enrollment Engine Prerequisite Fixes
-- Fixes missing prerequisites for Summer and 4th Year courses

-- Fix PRAC 101 prerequisites: requires CAP 101 AND IT 308
UPDATE courses SET prerequisites = 'CAP 101, IT 308' WHERE code = 'PRAC 101' AND (prerequisites IS NULL OR prerequisites = '-' OR prerequisites = '');

-- Fix CAP 101 prerequisites: requires Third Year Standing
UPDATE courses SET prerequisites = 'Third Year Standing' WHERE code = 'CAP 101' AND (prerequisites IS NULL OR prerequisites = '-' OR prerequisites = '');

-- Fix SP 101 prerequisites: requires Third Year Standing
UPDATE courses SET prerequisites = 'Third Year Standing' WHERE code = 'SP 101' AND (prerequisites IS NULL OR prerequisites = '-' OR prerequisites = '');

-- Add enrollment_recommendations table for tracking generated recommendations
CREATE TABLE IF NOT EXISTS enrollment_recommendations_log (
  id INT AUTO_INCREMENT PRIMARY KEY,
  student_id VARCHAR(50) NOT NULL,
  target_year INT NOT NULL,
  target_semester VARCHAR(20) NOT NULL,
  eligible_subjects JSON,
  blocked_subjects JSON,
  retake_required JSON,
  summer_eligibility JSON,
  recommendation_data JSON,
  generated_by VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_student (student_id),
  INDEX idx_target (target_year, target_semester),
  INDEX idx_created (created_at)
);

-- Insert migration record
INSERT INTO schema_migrations (version) VALUES ('005_enrollment_engine_prerequisites')
ON DUPLICATE KEY UPDATE applied_at = CURRENT_TIMESTAMP;
