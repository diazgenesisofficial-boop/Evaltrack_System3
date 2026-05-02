/**
 * Curriculum Routes
 * Routes for curriculum endpoints
 */

const express = require('express');
const router = express.Router();
const curriculumController = require('../controllers/curriculumController');
const { verifyToken } = require('../middleware/auth');

/**
 * @route   GET /api/curriculum/bsit
 * @desc    Get full BSIT curriculum
 * @access  Public (with auth)
 */
router.get('/bsit', verifyToken, curriculumController.getFullCurriculum);

/**
 * @route   GET /api/curriculum/courses
 * @desc    Get all courses
 * @access  Public (with auth)
 */
router.get('/courses', verifyToken, curriculumController.getAllCourses);

/**
 * @route   GET /api/curriculum/:year/:semester
 * @desc    Get curriculum for specific year and semester
 * @access  Public (with auth)
 */
router.get('/:year/:semester', verifyToken, curriculumController.getCurriculumBySemester);

/**
 * @route   GET /api/curriculum/course/:courseCode
 * @desc    Get course details
 * @access  Public (with auth)
 */
router.get('/course/:courseCode', verifyToken, curriculumController.getCourseDetails);

/**
 * @route   GET /api/curriculum/prerequisites/:courseCode
 * @desc    Get prerequisite chain for a course
 * @access  Public (with auth)
 */
router.get('/prerequisites/:courseCode', verifyToken, curriculumController.getPrerequisiteChain);

module.exports = router;
