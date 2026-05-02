/**
 * Enhanced Evaluation Service
 * Improved prerequisite checking and duplicate prevention
 */

const {
  calculateStanding,
  calculateAverage,
  calculateRiskLevel,
  recommendLoad,
  isFailed,
  isPassed,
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
 * Check if student has already been evaluated for target semester
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @param {number} targetYear - Target year
 * @param {string} targetSemester - Target semester
 * @returns {Promise<boolean>} - True if already evaluated
 */
async function hasBeenEvaluated(db, studentId, targetYear, targetSemester) {
  return new Promise((resolve) => {
    // Check if evaluation_audit table exists
    db.query("SHOW TABLES LIKE 'evaluation_audit'", (tableErr, tables) => {
      if (tableErr || tables.length === 0) {
        // Table doesn't exist, assume not evaluated
        resolve(false);
        return;
      }
      
      const sql = `
        SELECT COUNT(*) as count 
        FROM evaluation_audit 
        WHERE student_id = ? AND target_year = ? AND target_semester = ?
      `;
      
      db.query(sql, [studentId, targetYear, targetSemester], (err, results) => {
        if (err) {
          console.error('Error checking evaluation history:', err);
          resolve(false);
          return;
        }
        resolve(results[0].count > 0);
      });
    });
  });
}

/**
 * Generate accurate subject recommendations based on prerequisites
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @param {number} targetYear - Target year level
 * @param {string} targetSemester - Target semester
 * @returns {Promise<Object>} - Enhanced recommendations
 */
async function generateAccurateRecommendations(db, studentId, targetYear, targetSemester) {
  // Get student info and grades
  const studentInfo = await getStudentInfo(db, studentId);
  if (!studentInfo) {
    throw new Error('Student not found');
  }

  const grades = await getStudentGrades(db, studentId);
  const gradeMap = {};
  grades.forEach(g => {
    // Support both snake_case (from DB) and camelCase (from transforms)
    const code = g.course_code || g.courseCode || g.code || g.course_code;
    const grade = g.grade || g.final_grade || g.course_grade || 0;
    if (code) {
      gradeMap[code] = grade;
    }
  });

  // Get all curriculum courses for the program
  const allCourses = await getAllCurriculumCourses(db, studentInfo.program_code);
  
  // Get courses for target semester
  const targetCourses = await getCurriculumCourses(db, targetYear, targetSemester, studentInfo.program_code);

  // Enhanced prerequisite checking
  const recommendations = {
    highlyRecommended: [],
    recommended: [],
    notRecommended: [],
    blocked: [],
    retakeRequired: []
  };

  // Analyze each course in target semester
  for (const course of targetCourses) {
    const prereqResult = canTakeCourse(course.code, course.prerequisites, gradeMap, {
      yearLevel: studentInfo.year_level
    });

    const courseGrade = gradeMap[course.code];
    const hasPassed = courseGrade && isPassed(courseGrade);
    const hasFailed = courseGrade && isFailed(courseGrade);

    if (hasFailed) {
      // Failed courses must be retaken
      recommendations.retakeRequired.push({
        ...course,
        reason: `Failed previously (grade: ${courseGrade}). Must retake.`,
        previousGrade: courseGrade,
        priority: 'HIGH'
      });
    } else if (hasPassed) {
      // Already passed - no need to take again
      continue; // Skip already passed courses
    } else if (prereqResult.canTake) {
      // Check if this is a core course or elective
      const isCore = course.course_type === 'IT' || course.course_type === 'GE';
      const hasAllPrereqsPassed = prereqResult.missingPrereqs.length === 0;
      
      if (isCore && hasAllPrereqsPassed) {
        recommendations.highlyRecommended.push({
          ...course,
          reason: 'Core course with all prerequisites satisfied',
          priority: 'HIGH'
        });
      } else if (hasAllPrereqsPassed) {
        recommendations.recommended.push({
          ...course,
          reason: 'All prerequisites satisfied',
          priority: 'MEDIUM'
        });
      } else {
        // Has some prerequisites but not all - might be partial eligibility
        recommendations.notRecommended.push({
          ...course,
          reason: `Some prerequisites not fully satisfied: ${prereqResult.reason}`,
          priority: 'LOW'
        });
      }
    } else {
      // Blocked by prerequisites
      recommendations.blocked.push({
        ...course,
        reason: prereqResult.reason,
        missingPrereqs: prereqResult.missingPrereqs,
        priority: 'BLOCKED'
      });
    }
  }

  // Check for prerequisite dependencies that should be prioritized
  const prerequisiteChain = await buildPrerequisiteChain(recommendations.blocked, allCourses, gradeMap);
  
  // Add prerequisite courses to recommendations if they're not already taken/passed
  for (const prereqInfo of prerequisiteChain) {
    const alreadyTaken = grades.some(g => (g.course_code || g.courseCode || g.code) === prereqInfo.courseCode);
    const alreadyRecommended = [...recommendations.highlyRecommended, ...recommendations.recommended]
      .some(c => c.code === prereqInfo.courseCode);
    
    if (!alreadyTaken && !alreadyRecommended) {
      const course = allCourses.find(c => c.code === prereqInfo.courseCode);
      if (course) {
        recommendations.highlyRecommended.push({
          ...course,
          reason: `Prerequisite for: ${prereqInfo.unlocks.join(', ')}`,
          priority: 'HIGH',
          isPrerequisiteFor: prereqInfo.unlocks
        });
      }
    }
  }

  // Sort by priority and units
  const sortByPriority = (a, b) => {
    const priorityOrder = { 'HIGH': 3, 'MEDIUM': 2, 'LOW': 1, 'BLOCKED': 0 };
    return priorityOrder[b.priority] - priorityOrder[a.priority] || (b.units - a.units);
  };

  Object.keys(recommendations).forEach(key => {
    recommendations[key].sort(sortByPriority);
  });

  return {
    student: {
      id: studentId,
      name: studentInfo.name,
      yearLevel: studentInfo.year_level,
      program: studentInfo.program_code,
      currentStanding: calculateStanding(grades),
      average: calculateAverage(grades)
    },
    targetSemester: {
      year: targetYear,
      semester: targetSemester
    },
    recommendations,
    summary: {
      totalCourses: targetCourses.length,
      highlyRecommended: recommendations.highlyRecommended.length,
      recommended: recommendations.recommended.length,
      notRecommended: recommendations.notRecommended.length,
      blocked: recommendations.blocked.length,
      retakeRequired: recommendations.retakeRequired.length,
      totalRecommendedUnits: [...recommendations.highlyRecommended, ...recommendations.recommended]
        .reduce((sum, c) => sum + (c.units || 0), 0)
    }
  };
}

/**
 * Build prerequisite chain to identify which courses unlock others
 * @param {Array} blockedCourses - Courses that are blocked
 * @param {Array} allCourses - All curriculum courses
 * @param {Object} gradeMap - Student grades
 * @returns {Array} - Prerequisite chain information
 */
async function buildPrerequisiteChain(blockedCourses, allCourses, gradeMap) {
  const chain = [];
  const processed = new Set();

  for (const blockedCourse of blockedCourses) {
    if (!blockedCourse.missingPrereqs || blockedCourse.missingPrereqs.length === 0) continue;

    for (const missingPrereq of blockedCourse.missingPrereqs) {
      if (processed.has(missingPrereq.code)) continue;
      
      const prereqCourse = allCourses.find(c => c.code === missingPrereq.code);
      if (prereqCourse && !gradeMap[missingPrereq.code]) {
        // Find all courses this prerequisite unlocks
        const unlocks = allCourses
          .filter(c => {
            const prereqs = parsePrerequisites(c.prerequisites);
            return prereqs.includes(missingPrereq.code);
          })
          .map(c => c.code);

        if (unlocks.length > 0) {
          chain.push({
            courseCode: missingPrereq.code,
            unlocks: unlocks,
            priority: unlocks.length > 1 ? 'HIGH' : 'MEDIUM'
          });
          processed.add(missingPrereq.code);
        }
      }
    }
  }

  return chain;
}

/**
 * Get comprehensive student information for monitoring
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @returns {Promise<Object>} - Complete student profile
 */
async function getComprehensiveStudentProfile(db, studentId) {
  try {
    // Get basic student info
    const studentInfo = await getStudentInfo(db, studentId);
    if (!studentInfo) {
      throw new Error('Student not found');
    }

    // Get all grades organized by semester
    let grades = [];
    let gradesBySemester = {};
    try {
      grades = await getStudentGrades(db, studentId);
      gradesBySemester = organizeGradesBySemester(grades);
    } catch (gradeErr) {
      console.log('Could not load grades, using empty data:', gradeErr.message);
    }

    // Calculate academic metrics
    const average = calculateAverage(grades);
    const standing = calculateStanding(grades);
    const riskLevel = calculateRiskLevel(grades);
    const failedSubjects = grades.filter(g => isFailed(g.grade));

    // Get curriculum progress
    let curriculumProgress = {
      overall: { totalCourses: 0, completedCourses: 0, progressPercentage: 0 },
      byType: {},
      estimatedGraduation: 'Unknown'
    };
    try {
      curriculumProgress = await calculateCurriculumProgress(db, studentId, studentInfo.program_code);
    } catch (progressErr) {
      console.log('Could not calculate curriculum progress:', progressErr.message);
    }

    // Get recommendations
    let recommendations = {
      highlyRecommended: [],
      recommended: [],
      notRecommended: [],
      blocked: [],
      retakeRequired: []
    };
    try {
      recommendations = await generateAccurateRecommendations(
        db, 
        studentId, 
        (studentInfo.year_level || 1) + 1, 
        '1st'
      );
    } catch (recErr) {
      console.log('Could not generate recommendations:', recErr.message);
    }

    return {
      basicInfo: studentInfo,
      academicMetrics: {
        average,
        standing,
        riskLevel,
        totalUnits: grades.reduce((sum, g) => sum + (g.units || 0), 0),
        failedSubjects: failedSubjects.length,
        completedCourses: grades.filter(g => isPassed(g.grade)).length
      },
      gradesBySemester,
      curriculumProgress,
      recommendations
    };
  } catch (error) {
    console.error('Error in getComprehensiveStudentProfile:', error);
    throw error;
  }
}

/**
 * Organize grades by semester for better visualization
 * @param {Array} grades - Student grades
 * @returns {Object} - Grades organized by year and semester
 */
function organizeGradesBySemester(grades) {
  const organized = {};

  grades.forEach(grade => {
    const year = grade.year || 'Unknown';
    const semester = grade.semester || 'Unknown';
    
    if (!organized[year]) {
      organized[year] = {};
    }
    
    if (!organized[year][semester]) {
      organized[year][semester] = {
        courses: [],
        totalUnits: 0,
        average: 0,
        standing: 'Regular'
      };
    }

    organized[year][semester].courses.push(grade);
    organized[year][semester].totalUnits += grade.units || 0;
  });

  // Calculate averages and standing for each semester
  Object.keys(organized).forEach(year => {
    Object.keys(organized[year]).forEach(semester => {
      const semData = organized[year][semester];
      const avg = calculateAverage(semData.courses);
      semData.average = avg;
      semData.standing = calculateStanding(semData.courses);
    });
  });

  return organized;
}

/**
 * Calculate curriculum progress percentage
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @param {string} programCode - Program code
 * @returns {Promise<Object>} - Progress information
 */
async function calculateCurriculumProgress(db, studentId, programCode) {
  try {
    const allCourses = await getAllCurriculumCourses(db, programCode);
    const grades = await getStudentGrades(db, studentId);
    
    const passedCourses = grades.filter(g => isPassed(g.grade));
    const passedCodes = new Set(passedCourses.map(g => g.course_code || g.courseCode || g.code));
    
    const totalCourses = allCourses.length;
    const completedCourses = passedCodes.size;
    const progressPercentage = totalCourses > 0 ? (completedCourses / totalCourses) * 100 : 0;

    // Group by course type for detailed progress
    const progressByType = {};
    allCourses.forEach(course => {
      if (!progressByType[course.course_type]) {
        progressByType[course.course_type] = { total: 0, completed: 0 };
      }
      progressByType[course.course_type].total++;
      if (passedCodes.has(course.code)) {
        progressByType[course.course_type].completed++;
      }
    });

    return {
      overall: {
        totalCourses,
        completedCourses,
        progressPercentage: Math.round(progressPercentage * 10) / 10
      },
      byType: progressByType,
      estimatedGraduation: estimateGraduation(progressPercentage)
    };
  } catch (error) {
    console.error('Error calculating curriculum progress:', error);
    return {
      overall: {
        totalCourses: 0,
        completedCourses: 0,
        progressPercentage: 0
      },
      byType: {},
      estimatedGraduation: 'Unknown'
    };
  }
}

/**
 * Estimate graduation based on progress
 * @param {number} progressPercentage - Current progress
 * @returns {string} - Graduation estimate
 */
function estimateGraduation(progressPercentage) {
  if (progressPercentage >= 90) return 'Expected next semester';
  if (progressPercentage >= 75) return 'On track';
  if (progressPercentage >= 50) return '2-3 semesters';
  return '3+ semesters';
}

// Helper functions (these would need to be implemented or imported)
async function getStudentInfo(db, studentId) {
  return new Promise((resolve, reject) => {
    const sql = `
      SELECT u.id, u.name, u.email, u.year_level, s.program_code, s.student_type, s.enrollment_status
      FROM users u
      LEFT JOIN students s ON u.id = s.user_id
      WHERE u.id = ? AND u.role = 'student'
    `;
    
    db.query(sql, [studentId], (err, results) => {
      if (err) reject(err);
      else resolve(results[0] || null);
    });
  });
}

async function getStudentGrades(db, studentId) {
  return new Promise((resolve) => {
    // First check if student_grades table exists
    db.query("SHOW TABLES LIKE 'student_grades'", (tableErr, tables) => {
      if (tableErr || tables.length === 0) {
        // Table doesn't exist, return empty array
        console.log('student_grades table not found, returning empty grades');
        resolve([]);
        return;
      }
      
      const sql = `
        SELECT course_code, course_title, grade, units, year, semester, term
        FROM student_grades
        WHERE student_id = ?
        ORDER BY year, semester, course_code
      `;
      
      db.query(sql, [studentId], (err, results) => {
        if (err) {
          console.error('Error fetching student grades:', err);
          resolve([]);
        } else {
          resolve(results || []);
        }
      });
    });
  });
}

async function getAllCurriculumCourses(db, programCode) {
  return new Promise((resolve) => {
    const sql = `
      SELECT c.code, c.title, c.units, c.course_type, c.prerequisites, 
             cc.year_level, cc.semester, cc.sequence_order
      FROM courses c
      JOIN curriculum_courses cc ON c.code = cc.course_code
      JOIN curricula cur ON cc.curriculum_id = cur.id
      WHERE cur.program_code = ? AND cur.is_active = 1
      ORDER BY cc.year_level, cc.semester, cc.sequence_order
    `;
    
    db.query(sql, [programCode], (err, results) => {
      if (err) {
        console.error('Error fetching curriculum courses:', err);
        // Fallback to simple courses query
        const fallbackSql = `
          SELECT code, title, units, course_type, prerequisites
          FROM courses
          ORDER BY code
        `;
        db.query(fallbackSql, (fallbackErr, fallbackResults) => {
          if (fallbackErr) {
            console.error('Fallback query also failed:', fallbackErr);
            resolve([]);
          } else {
            resolve(fallbackResults || []);
          }
        });
      } else {
        resolve(results || []);
      }
    });
  });
}

function parsePrerequisites(prerequisites) {
  if (!prerequisites || prerequisites === '-' || prerequisites === 'NULL') {
    return [];
  }
  
  return prerequisites
    .split(',')
    .map(p => p.trim())
    .filter(p => p.length > 0);
}

module.exports = {
  hasBeenEvaluated,
  generateAccurateRecommendations,
  getComprehensiveStudentProfile,
  organizeGradesBySemester,
  calculateCurriculumProgress
};
