/**
 * Authentication Middleware
 * JWT verification and role-based access control
 */

const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Role definitions
const ROLES = {
  ADMIN: 'admin',
  DEAN: 'dean',
  REGISTRAR: 'registrar',
  INSTRUCTOR: 'instructor',
  STUDENT: 'student',
  PROGRAM_HEAD: 'program_head'
};

// Role hierarchy (higher index = more permissions)
const ROLE_HIERARCHY = [
  ROLES.STUDENT,
  ROLES.INSTRUCTOR,
  ROLES.REGISTRAR,
  ROLES.PROGRAM_HEAD,
  ROLES.DEAN,
  ROLES.ADMIN
];

/**
 * Verify JWT token middleware
 */
function verifyToken(req, res, next) {
  const authHeader = req.headers.authorization;
  
  if (!authHeader) {
    return res.status(401).json({ error: 'Access denied. No token provided.' });
  }

  const token = authHeader.startsWith('Bearer ') 
    ? authHeader.slice(7) 
    : authHeader;

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    console.error('[Auth] Token verification failed:', error.message);
    return res.status(401).json({ error: 'Invalid token' });
  }
}

/**
 * Check if user has required role
 * @param {string} userRole - User's role
 * @param {string} requiredRole - Required role
 * @returns {boolean}
 */
function hasRole(userRole, requiredRole) {
  const userIdx = ROLE_HIERARCHY.indexOf(userRole);
  const requiredIdx = ROLE_HIERARCHY.indexOf(requiredRole);
  
  if (userIdx === -1 || requiredIdx === -1) {
    return false;
  }
  
  return userIdx >= requiredIdx;
}

/**
 * Require specific role middleware
 * @param {string} role - Required role
 */
function requireRole(role) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    const userRole = req.user.role;
    
    if (!hasRole(userRole, role)) {
      return res.status(403).json({ 
        error: 'Access denied. Insufficient permissions.',
        required: role,
        current: userRole
      });
    }

    next();
  };
}

/**
 * Require admin role
 */
const requireAdmin = requireRole(ROLES.ADMIN);

/**
 * Require program head or higher
 */
const requireProgramHead = requireRole(ROLES.PROGRAM_HEAD);

/**
 * Require instructor or higher
 */
const requireInstructor = requireRole(ROLES.INSTRUCTOR);

/**
 * Check if user can access student data
 * User can access if they are the student, or have appropriate role
 */
function requireSelfOrAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  const targetStudentId = req.params.id || req.params.studentId;
  const userId = req.user.id;
  const userRole = req.user.role;

  // Admin, Dean, Program Head, Registrar can access any student
  if ([ROLES.ADMIN, ROLES.DEAN, ROLES.PROGRAM_HEAD, ROLES.REGISTRAR].includes(userRole)) {
    return next();
  }

  // Students can only access their own data
  if (userRole === ROLES.STUDENT && userId === targetStudentId) {
    return next();
  }

  // Instructors can access students they teach (would need additional check)
  if (userRole === ROLES.INSTRUCTOR) {
    // For now, allow - can be restricted further with enrollment checks
    return next();
  }

  return res.status(403).json({ error: 'Access denied. Can only access own data.' });
}

/**
 * Log audit action
 * @param {Object} db - Database connection
 * @param {Object} action - Action details
 */
async function logAudit(db, action) {
  const { userId, action: actionType, targetId, details } = action;
  
  return new Promise((resolve, reject) => {
    const query = `
      INSERT INTO evaluation_audit 
      (student_id, evaluated_by, evaluation_data, created_at)
      VALUES (?, ?, ?, NOW())
    `;
    
    const data = JSON.stringify({
      action: actionType,
      targetId,
      details,
      timestamp: new Date().toISOString()
    });

    db.query(query, [targetId, userId, data], (err) => {
      if (err) {
        console.error('[Auth] Audit log error:', err);
        reject(err);
      } else {
        resolve();
      }
    });
  });
}

/**
 * Middleware to log evaluation actions
 * @param {Object} db - Database connection
 */
function auditEvaluation(db) {
  return (req, res, next) => {
    // Store original json method
    const originalJson = res.json;
    
    res.json = function(data) {
      // Restore original method
      res.json = originalJson;
      
      // Log if evaluation was successful
      if (res.statusCode === 200 && req.user) {
        logAudit(db, {
          userId: req.user.id,
          action: 'EVALUATE_STUDENT',
          targetId: req.params.studentId || req.body.studentId,
          details: { endpoint: req.path }
        }).catch(err => console.error('[Audit] Failed to log:', err));
      }
      
      return res.json(data);
    };
    
    next();
  };
}

module.exports = {
  verifyToken,
  requireRole,
  requireAdmin,
  requireProgramHead,
  requireInstructor,
  requireSelfOrAdmin,
  auditEvaluation,
  logAudit,
  hasRole,
  ROLES,
  ROLE_HIERARCHY,
  JWT_SECRET
};
