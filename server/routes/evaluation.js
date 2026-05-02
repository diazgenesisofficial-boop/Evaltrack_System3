/**
 * Evaluation Routes
 * Routes for academic evaluation endpoints
 */

const express = require('express');
const router = express.Router();
const evaluationController = require('../controllers/evaluationController');
const { verifyToken, requireProgramHead, requireSelfOrAdmin } = require('../middleware/auth');

/**
 * @route   POST /api/evaluation/run
 * @desc    Run full evaluation for a student
 * @access  Program Head, Admin, or Self
 */
router.post('/run', verifyToken, requireSelfOrAdmin, evaluationController.runEvaluation);

/**
 * @route   GET /api/evaluation/student/:studentId
 * @desc    Get basic student evaluation
 * @access  Program Head, Admin, or Self
 */
router.get('/student/:studentId', verifyToken, requireSelfOrAdmin, evaluationController.getStudentEvaluation);

/**
 * @route   GET /api/evaluation/load/:studentId
 * @desc    Get next semester load for student
 * @access  Program Head, Admin, or Self
 */
router.get('/load/:studentId', verifyToken, requireSelfOrAdmin, evaluationController.getNextSemesterLoad);

/**
 * @route   POST /api/evaluation/what-if
 * @desc    Run what-if simulation
 * @access  Program Head, Admin, or Self
 */
router.post('/what-if', verifyToken, requireSelfOrAdmin, evaluationController.whatIfSimulation);

/**
 * @route   POST /api/evaluation/recommend
 * @desc    Generate AI subject load recommendation
 * @access  Program Head, Admin
 */
router.post('/recommend', verifyToken, requireProgramHead, evaluationController.generateRecommendation);

/**
 * @route   GET /api/evaluation/audit/:studentId
 * @desc    Get evaluation audit logs
 * @access  Program Head, Admin
 */
router.get('/audit/:studentId', verifyToken, requireProgramHead, evaluationController.getAuditLogs);

/**
 * @route   GET /api/evaluation/profile/:studentId
 * @desc    Get comprehensive student profile for monitoring
 * @access  Program Head, Admin, or Self
 */
router.get('/profile/:studentId', verifyToken, requireSelfOrAdmin, evaluationController.getStudentProfile);

/**
 * @route   POST /api/evaluation/enrollment-recommendation
 * @desc    Generate enrollment recommendation using rule-based engine
 * @access  Program Head, Admin, or Instructor
 */
router.post('/enrollment-recommendation', verifyToken, requireSelfOrAdmin, evaluationController.getEnrollmentRecommendation);

module.exports = router;
