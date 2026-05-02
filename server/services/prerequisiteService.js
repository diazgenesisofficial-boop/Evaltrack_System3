/**
 * Prerequisite Service
 * Handles prerequisite checking and validation for courses
 */

const { isPassed } = require('../utils/academicRules');

/**
 * Parse prerequisite string into array of course codes
 * Handles formats like:
 * - "IT 102" -> ["IT 102"]
 * - "IT 102, IT 103" -> ["IT 102", "IT 103"]
 * - "Third Year Standing" -> ["STANDING_3"]
 * - "-" or null -> []
 * @param {string} prerequisites - Prerequisite string from database
 * @returns {Array} - Array of prerequisite course codes
 */
function parsePrerequisites(prerequisites) {
  if (!prerequisites || prerequisites === '-' || prerequisites === 'NULL') {
    return [];
  }

  // Handle special standing requirements
  if (prerequisites.toLowerCase().includes('standing')) {
    const yearMatch = prerequisites.match(/(First|Second|Third|Fourth)\s+Year/i);
    if (yearMatch) {
      const yearMap = {
        'First': 1, 'Second': 2, 'Third': 3, 'Fourth': 4
      };
      return [`STANDING_${yearMap[yearMatch[1]]}`];
    }
    return ['STANDING_3']; // Default to third year standing
  }

  // Split by comma and clean up
  return prerequisites
    .split(',')
    .map(p => p.trim())
    .filter(p => p.length > 0);
}

/**
 * Check if a student can take a course based on prerequisites
 * @param {string} courseCode - The course to check
 * @param {string} prerequisites - Prerequisite string from database
 * @param {Object} studentGrades - Map of courseCode -> grade
 * @param {Object} studentInfo - Student info including yearLevel
 * @returns {Object} - { canTake: boolean, reason: string, missingPrereqs: Array }
 */
function canTakeCourse(courseCode, prerequisites, studentGrades, studentInfo = {}) {
  const prereqs = parsePrerequisites(prerequisites);
  
  if (prereqs.length === 0) {
    return {
      canTake: true,
      reason: 'No prerequisites required',
      missingPrereqs: []
    };
  }

  const missingPrereqs = [];
  
  for (const prereq of prereqs) {
    // Handle standing requirements
    if (prereq.startsWith('STANDING_')) {
      const requiredYear = parseInt(prereq.replace('STANDING_', ''));
      const currentYear = studentInfo.yearLevel || 1;
      
      if (currentYear < requiredYear) {
        missingPrereqs.push({
          code: prereq,
          type: 'standing',
          required: requiredYear,
          current: currentYear
        });
      }
      continue;
    }

    // Handle course prerequisites
    const grade = studentGrades[prereq];
    
    if (grade === undefined || grade === null) {
      missingPrereqs.push({
        code: prereq,
        type: 'not_taken',
        grade: null
      });
    } else if (!isPassed(parseFloat(grade))) {
      missingPrereqs.push({
        code: prereq,
        type: 'failed',
        grade: grade
      });
    }
  }

  if (missingPrereqs.length === 0) {
    return {
      canTake: true,
      reason: 'All prerequisites satisfied',
      missingPrereqs: []
    };
  }

  // Build reason message
  const reasons = missingPrereqs.map(mp => {
    if (mp.type === 'standing') {
      return `Requires ${mp.required}nd Year Standing (currently ${mp.current}st year)`;
    }
    if (mp.type === 'not_taken') {
      return `Prerequisite ${mp.code} not yet taken`;
    }
    if (mp.type === 'failed') {
      return `Prerequisite ${mp.code} not passed (grade: ${mp.grade})`;
    }
    return `${mp.code} requirement not met`;
  });

  return {
    canTake: false,
    reason: reasons.join('; '),
    missingPrereqs
  };
}

/**
 * Get all courses that are blocked for a student
 * @param {Array} courses - Array of course objects with code and prerequisites
 * @param {Object} studentGrades - Map of courseCode -> grade
 * @param {Object} studentInfo - Student info
 * @returns {Array} - Array of blocked courses with reasons
 */
function getBlockedCourses(courses, studentGrades, studentInfo) {
  return courses
    .map(course => {
      const result = canTakeCourse(course.code, course.prerequisites, studentGrades, studentInfo);
      if (!result.canTake) {
        return {
          code: course.code,
          title: course.title,
          units: course.units,
          reason: result.reason,
          missingPrereqs: result.missingPrereqs
        };
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * Get all courses that a student is eligible to take
 * @param {Array} courses - Array of course objects
 * @param {Object} studentGrades - Map of courseCode -> grade
 * @param {Object} studentInfo - Student info
 * @returns {Array} - Array of eligible courses
 */
function getEligibleCourses(courses, studentGrades, studentInfo) {
  return courses
    .map(course => {
      const result = canTakeCourse(course.code, course.prerequisites, studentGrades, studentInfo);
      if (result.canTake) {
        return {
          code: course.code,
          title: course.title,
          units: course.units,
          prerequisites: course.prerequisites
        };
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * Check if a student has passed a specific course
 * @param {string} courseCode - Course code to check
 * @param {Object} studentGrades - Map of courseCode -> grade
 * @returns {boolean}
 */
function hasPassedCourse(courseCode, studentGrades) {
  const grade = studentGrades[courseCode];
  return grade !== undefined && grade !== null && isPassed(parseFloat(grade));
}

/**
 * Get prerequisite chain for a course (recursive)
 * @param {string} courseCode - Starting course
 * @param {Array} allCourses - All courses with prerequisites
 * @param {Set} visited - Track visited courses to prevent infinite loops
 * @returns {Array} - Chain of prerequisites
 */
function getDependentCourses(courseCode, allCourses) {
  return allCourses.filter(course => {
    const prereqs = parsePrerequisites(course.prerequisites);
    return prereqs.includes(courseCode);
  });
}

function getPrerequisiteChain(courseCode, allCourses, visited = new Set()) {
  if (visited.has(courseCode)) {
    return [];
  }
  
  visited.add(courseCode);
  
  const course = allCourses.find(c => c.code === courseCode);
  if (!course || !course.prerequisites) {
    return [];
  }

  const directPrereqs = parsePrerequisites(course.prerequisites);
  const chain = [...directPrereqs];

  for (const prereq of directPrereqs) {
    if (!prereq.startsWith('STANDING_')) {
      const subChain = getPrerequisiteChain(prereq, allCourses, visited);
      chain.push(...subChain);
    }
  }

  return [...new Set(chain)]; // Remove duplicates
}

module.exports = {
  parsePrerequisites,
  canTakeCourse,
  getBlockedCourses,
  getEligibleCourses,
  hasPassedCourse,
  getDependentCourses,
  getPrerequisiteChain
};
