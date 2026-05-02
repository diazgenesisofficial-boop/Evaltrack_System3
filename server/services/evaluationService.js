/**
 * Evaluation Service
 * Core rule engine for academic evaluation
 */

const {
  calculateStanding,
  calculateAverage,
  calculateRiskLevel,
  recommendLoad,
  isFailed,
  ACADEMIC_RULES
} = require('../utils/academicRules');

const {
  getCurriculumCourses,
  getCourseByCode
} = require('./curriculumService');

const {
  canTakeCourse,
  getBlockedCourses,
  getEligibleCourses,
  getDependentCourses
} = require('./prerequisiteService');

/**
 * Evaluate a student's academic status
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @returns {Promise<Object>} - Complete evaluation result
 */
async function evaluateStudent(db, studentId) {
  // Get student info
  const studentInfo = await getStudentInfo(db, studentId);
  if (!studentInfo) {
    throw new Error('Student not found');
  }

  // Get student grades
  const grades = await getStudentGrades(db, studentId);

  // Calculate metrics
  const average = calculateAverage(grades);
  const standing = calculateStanding(grades);
  const riskLevel = calculateRiskLevel(grades);
  const failedSubjects = grades.filter(g => isFailed(g.grade));
  const loadRecommendation = recommendLoad(standing, failedSubjects.length);

  return {
    student: {
      id: studentId,
      name: studentInfo.name,
      yearLevel: studentInfo.year_level,
      program: studentInfo.program_code,
      average,
      standing
    },
    grades: {
      completed: grades,
      failed: failedSubjects,
      failureCount: failedSubjects.length
    },
    assessment: {
      riskLevel,
      loadRecommendation,
      criticalPrerequisites: identifyCriticalFailures(failedSubjects)
    }
  };
}

/**
 * Generate next semester subject load with eligibility checking
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @param {number} targetYear - Target year level
 * @param {string} targetSemester - Target semester ('1st', '2nd', 'Summer')
 * @returns {Promise<Object>} - Eligible and blocked subjects
 */
async function generateNextSemesterLoad(db, studentId, targetYear, targetSemester) {
  // Get student info and grades
  const studentInfo = await getStudentInfo(db, studentId);
  if (!studentInfo) {
    throw new Error('Student not found');
  }

  const grades = await getStudentGrades(db, studentId);
  const gradeMap = {};
  grades.forEach(g => {
    gradeMap[g.courseCode] = g.grade;
  });

  // Get curriculum for target semester
  const courses = await getCurriculumCourses(db, targetYear, targetSemester, studentInfo.program_code);

  // Check eligibility for each course
  const eligible = [];
  const blocked = [];

  for (const course of courses) {
    const result = canTakeCourse(course.code, course.prerequisites, gradeMap, {
      yearLevel: studentInfo.year_level
    });

    if (result.canTake) {
      eligible.push({
        code: course.code,
        title: course.title,
        units: parseFloat(course.units),
        prerequisites: course.prerequisites
      });
    } else {
      blocked.push({
        code: course.code,
        title: course.title,
        units: parseFloat(course.units),
        reason: result.reason,
        missingPrereqs: result.missingPrereqs
      });
    }
  }

  // Calculate total units
  const eligibleUnits = eligible.reduce((sum, c) => sum + c.units, 0);
  const blockedUnits = blocked.reduce((sum, c) => sum + c.units, 0);

  return {
    targetSemester: {
      year: targetYear,
      semester: targetSemester
    },
    eligible: {
      courses: eligible,
      totalUnits: eligibleUnits
    },
    blocked: {
      courses: blocked,
      totalUnits: blockedUnits
    },
    summary: {
      totalCourses: courses.length,
      eligibleCount: eligible.length,
      blockedCount: blocked.length
    }
  };
}

/**
 * Run complete evaluation including next semester eligibility
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @param {number} targetYear - Target year level (optional, defaults to next year)
 * @param {string} targetSemester - Target semester (optional, defaults to next semester)
 * @returns {Promise<Object>} - Complete evaluation with AI-ready data
 */
async function runFullEvaluation(db, studentId, targetYear, targetSemester) {
  // Get basic evaluation
  const evaluation = await evaluateStudent(db, studentId);

  // Determine target semester if not provided
  const studentYear = evaluation.student.yearLevel;
  const nextSem = getNextSemester(studentYear, targetSemester);
  const targetY = targetYear || nextSem.year;
  const targetS = targetSemester || nextSem.semester;

  // Get next semester load
  const nextLoad = await generateNextSemesterLoad(db, studentId, targetY, targetS);

  // Get failed subjects that need to be retaken
  const failedSubjects = evaluation.grades.failed;
  const retakeRecommendations = await getRetakeRecommendations(db, failedSubjects);

  return {
    student: evaluation.student,
    completedSubjects: evaluation.grades.completed.map(g => ({
      code: g.courseCode,
      title: g.courseTitle,
      grade: g.grade,
      status: isFailed(g.grade) ? 'Failed' : 'Passed',
      semester: g.semester
    })),
    nextSemester: {
      year: targetY,
      semester: targetS,
      eligibleSubjects: nextLoad.eligible.courses,
      eligibleUnits: nextLoad.eligible.totalUnits,
      blockedSubjects: nextLoad.blocked.courses,
      blockedUnits: nextLoad.blocked.totalUnits
    },
    riskAssessment: {
      level: evaluation.assessment.riskLevel,
      failedCount: evaluation.grades.failureCount,
      criticalPrerequisites: evaluation.assessment.criticalPrerequisites,
      loadRecommendation: evaluation.assessment.loadRecommendation
    },
    retakeRecommendations,
    aiContext: generateAIContext(evaluation, nextLoad, retakeRecommendations)
  };
}

/**
 * What-if simulation: Check eligibility if student passes certain subjects
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @param {Array} hypotheticalPasses - Array of course codes to simulate passing
 * @param {number} targetYear - Target year level
 * @param {string} targetSemester - Target semester
 * @returns {Promise<Object>} - Simulated eligibility
 */
async function whatIfSimulation(db, studentId, hypotheticalPasses, targetYear, targetSemester) {
  // Get current grades
  const grades = await getStudentGrades(db, studentId);
  const gradeMap = {};
  grades.forEach(g => {
    gradeMap[g.courseCode] = g.grade;
  });

  // Add hypothetical passes (grade 75)
  hypotheticalPasses.forEach(code => {
    gradeMap[code] = 75;
  });

  // Get curriculum for target semester
  const studentInfo = await getStudentInfo(db, studentId);
  const courses = await getCurriculumCourses(db, targetYear, targetSemester, studentInfo.program_code);

  // Check eligibility with hypothetical grades
  const eligible = [];
  const newlyEligible = [];

  for (const course of courses) {
    const result = canTakeCourse(course.code, course.prerequisites, gradeMap, {
      yearLevel: studentInfo.year_level
    });

    if (result.canTake) {
      const courseData = {
        code: course.code,
        title: course.title,
        units: parseFloat(course.units)
      };

      eligible.push(courseData);

      // Check if this was previously blocked
      const originalResult = canTakeCourse(course.code, course.prerequisites, 
        grades.reduce((acc, g) => { acc[g.courseCode] = g.grade; return acc; }, {}),
        { yearLevel: studentInfo.year_level }
      );

      if (!originalResult.canTake) {
        newlyEligible.push(courseData);
      }
    }
  }

  return {
    simulation: {
      hypotheticalPasses,
      targetYear,
      targetSemester
    },
    results: {
      eligible,
      newlyEligible,
      newlyEligibleCount: newlyEligible.length
    }
  };
}

/**
 * Get student information
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @returns {Promise<Object>}
 */
async function getStudentInfo(db, studentId) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT 
        s.id,
        s.user_id,
        s.program_code,
        s.year_level,
        s.student_type,
        u.name,
        u.email
      FROM students s
      JOIN users u ON s.user_id = u.id
      WHERE s.id = ?
      LIMIT 1
    `;

    db.query(query, [studentId], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results && results.length > 0 ? results[0] : null);
      }
    });
  });
}

/**
 * Get student grades
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @returns {Promise<Array>}
 */
async function getStudentGrades(db, studentId) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT 
        sg.id,
        sg.course_code as courseCode,
        c.title as courseTitle,
        sg.grade,
        sg.term as semester,
        sg.grade_status as status
      FROM student_grades sg
      JOIN courses c ON sg.course_code = c.code
      WHERE sg.student_id = ?
      ORDER BY sg.term, sg.course_code
    `;

    db.query(query, [studentId], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results || []);
      }
    });
  });
}

/**
 * Identify critical prerequisite failures
 * @param {Array} failedSubjects - Array of failed subject objects
 * @returns {Array} - Critical prerequisite codes
 */
function identifyCriticalFailures(failedSubjects) {
  const criticalSubjects = ['IT 102', 'IT 103', 'IT 201', 'IT 203', 'IT 205', 'IT 301'];
  return failedSubjects
    .filter(f => criticalSubjects.some(cs => f.courseCode?.includes(cs)))
    .map(f => f.courseCode);
}

/**
 * Get recommendations for retaking failed subjects
 * @param {Object} db - Database connection
 * @param {Array} failedSubjects - Array of failed subjects
 * @returns {Promise<Array>}
 */
async function getRetakeRecommendations(db, failedSubjects) {
  const recommendations = [];

  for (const subject of failedSubjects) {
    // Get courses that depend on this subject
    const dependents = await getDependentCourses(db, subject.courseCode);
    
    recommendations.push({
      courseCode: subject.courseCode,
      courseTitle: subject.courseTitle,
      currentGrade: subject.grade,
      priority: dependents.length > 0 ? 'High' : 'Medium',
      blockingCount: dependents.length,
      blockingCourses: dependents.map(d => d.code)
    });
  }

  // Sort by priority (High first) then by blocking count
  return recommendations.sort((a, b) => {
    if (a.priority === 'High' && b.priority !== 'High') return -1;
    if (a.priority !== 'High' && b.priority === 'High') return 1;
    return b.blockingCount - a.blockingCount;
  });
}

/**
 * Get next semester based on current
 * @param {number} currentYear - Current year level
 * @param {string} currentSemester - Current semester
 * @returns {Object} - Next year and semester
 */
function getNextSemester(currentYear, currentSemester) {
  const semOrder = ['1st', '2nd', 'Summer'];
  const currentIdx = semOrder.indexOf(currentSemester);
  
  if (currentIdx === -1) {
    // Default to next year 1st sem
    return { year: currentYear + 1, semester: '1st' };
  }

  const nextIdx = (currentIdx + 1) % semOrder.length;
  const nextYear = nextIdx === 0 ? currentYear + 1 : currentYear;
  
  return { year: nextYear, semester: semOrder[nextIdx] };
}

/**
 * Generate AI context for prompt building
 * @param {Object} evaluation - Evaluation result
 * @param {Object} nextLoad - Next semester load
 * @param {Array} retakeRecommendations - Retake recommendations
 * @returns {Object} - Formatted context for AI
 */
function generateAIContext(evaluation, nextLoad, retakeRecommendations) {
  return {
    studentSummary: {
      name: evaluation.student.name,
      yearLevel: evaluation.student.yearLevel,
      average: evaluation.student.average,
      standing: evaluation.student.standing,
      failedCount: evaluation.grades.failureCount
    },
    gradesTable: evaluation.grades.completed.map(g => ({
      course: g.courseCode,
      grade: g.grade,
      status: isFailed(g.grade) ? 'FAILED' : 'PASSED'
    })),
    eligibleSubjects: nextLoad.eligible.courses.map(c => ({
      code: c.code,
      title: c.title,
      units: c.units
    })),
    blockedSubjects: nextLoad.blocked.courses.map(c => ({
      code: c.code,
      title: c.title,
      reason: c.reason
    })),
    retakePriority: retakeRecommendations.map(r => ({
      course: r.courseCode,
      priority: r.priority,
      blocking: r.blockingCount
    }))
  };
}

module.exports = {
  evaluateStudent,
  generateNextSemesterLoad,
  runFullEvaluation,
  whatIfSimulation,
  getStudentInfo,
  getStudentGrades
};
