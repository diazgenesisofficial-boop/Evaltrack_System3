/**
 * Curriculum Controller
 * Handles curriculum-related HTTP requests
 */

const curriculumService = require('../services/curriculumService');

/**
 * Get full BSIT curriculum
 * GET /api/curriculum/bsit
 */
async function getFullCurriculum(req, res) {
  try {
    const db = req.app.locals.db;
    const curriculum = await curriculumService.getFullCurriculum(db, 'BSIT');
    res.json(curriculum);
  } catch (error) {
    console.error('[CurriculumController] Get curriculum error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch curriculum',
      message: error.message 
    });
  }
}

/**
 * Get curriculum for specific year and semester
 * GET /api/curriculum/:year/:semester
 */
async function getCurriculumBySemester(req, res) {
  try {
    const db = req.app.locals.db;
    const yearLevel = parseInt(req.params.year);
    const semester = req.params.semester;

    if (isNaN(yearLevel) || yearLevel < 1 || yearLevel > 4) {
      return res.status(400).json({ error: 'Invalid year level. Must be 1-4.' });
    }

    if (!['1st', '2nd', 'Summer'].includes(semester)) {
      return res.status(400).json({ error: 'Invalid semester. Must be 1st, 2nd, or Summer.' });
    }

    const courses = await curriculumService.getCurriculumCourses(db, yearLevel, semester, 'BSIT');
    
    const totalUnits = courses.reduce((sum, c) => sum + parseFloat(c.units), 0);

    res.json({
      yearLevel,
      semester,
      courses,
      totalUnits,
      courseCount: courses.length
    });

  } catch (error) {
    console.error('[CurriculumController] Get semester curriculum error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch curriculum',
      message: error.message 
    });
  }
}

/**
 * Get course details
 * GET /api/curriculum/course/:courseCode
 */
async function getCourseDetails(req, res) {
  try {
    const db = req.app.locals.db;
    const { courseCode } = req.params;

    const course = await curriculumService.getCourseByCode(db, courseCode);
    
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Get dependent courses
    const dependents = await curriculumService.getDependentCourses(db, courseCode);

    res.json({
      ...course,
      dependents: dependents.map(d => ({
        code: d.code,
        title: d.title,
        units: d.units
      }))
    });

  } catch (error) {
    console.error('[CurriculumController] Get course details error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch course details',
      message: error.message 
    });
  }
}

/**
 * Get all courses
 * GET /api/curriculum/courses
 */
async function getAllCourses(req, res) {
  try {
    const db = req.app.locals.db;
    const courses = await curriculumService.getAllCourses(db, 'BSIT');
    res.json({ courses });
  } catch (error) {
    console.error('[CurriculumController] Get all courses error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch courses',
      message: error.message 
    });
  }
}

/**
 * Get prerequisite chain for a course
 * GET /api/curriculum/prerequisites/:courseCode
 */
async function getPrerequisiteChain(req, res) {
  try {
    const db = req.app.locals.db;
    const { courseCode } = req.params;

    const course = await curriculumService.getCourseByCode(db, courseCode);
    if (!course) {
      return res.status(404).json({ error: 'Course not found' });
    }

    // Get all courses for chain analysis
    const allCourses = await curriculumService.getAllCourses(db, 'BSIT');
    
    // Build prerequisite tree
    const prereqChain = buildPrerequisiteTree(courseCode, allCourses, new Set());

    res.json({
      course: courseCode,
      prerequisiteChain: prereqChain
    });

  } catch (error) {
    console.error('[CurriculumController] Get prerequisite chain error:', error);
    res.status(500).json({ 
      error: 'Failed to fetch prerequisite chain',
      message: error.message 
    });
  }
}

/**
 * Build prerequisite tree recursively
 * @param {string} courseCode - Course code
 * @param {Array} allCourses - All courses
 * @param {Set} visited - Visited courses
 * @returns {Object} - Prerequisite tree
 */
function buildPrerequisiteTree(courseCode, allCourses, visited) {
  if (visited.has(courseCode)) {
    return null;
  }
  
  visited.add(courseCode);
  
  const course = allCourses.find(c => c.code === courseCode);
  if (!course) {
    return null;
  }

  const prereqs = course.prerequisites 
    ? course.prerequisites.split(',').map(p => p.trim()).filter(p => p !== '-')
    : [];

  const tree = {
    code: courseCode,
    title: course.title,
    prerequisites: []
  };

  for (const prereq of prereqs) {
    if (!prereq.toLowerCase().includes('standing')) {
      const subTree = buildPrerequisiteTree(prereq, allCourses, visited);
      if (subTree) {
        tree.prerequisites.push(subTree);
      }
    }
  }

  return tree;
}

module.exports = {
  getFullCurriculum,
  getCurriculumBySemester,
  getCourseDetails,
  getAllCourses,
  getPrerequisiteChain
};
