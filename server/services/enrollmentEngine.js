/**
 * Enrollment Engine
 * Core rule-based engine for accurate enrollment recommendations
 * 
 * Rules:
 * 1. Passing grade = 75 and above
 * 2. Prerequisites must be PASSED before enrolling in dependent courses
 * 3. Auto-progression: if ALL subjects in a semester are passed → recommend next semester
 * 4. If FAILED a subject → must retake; dependent courses are BLOCKED
 * 5. Summer: ONLY if 3rd year standing AND all 3rd year major (IT) subjects passed
 * 6. 4th Year: STRICT validation (CAP 102 requires CAP 101, PRAC 101 requires CAP 101 + IT 308)
 */

const { isPassed, isFailed, calculateStanding, calculateAverage } = require('../utils/academicRules');
const { canTakeCourse, parsePrerequisites, getDependentCourses } = require('./prerequisiteService');
const { getCurriculumCourses } = require('./curriculumService');

// Semester progression order for BSIT
const SEMESTER_ORDER = [
  { year: 1, semester: '1st' },
  { year: 1, semester: '2nd' },
  { year: 2, semester: '1st' },
  { year: 2, semester: '2nd' },
  { year: 3, semester: '1st' },
  { year: 3, semester: '2nd' },
  { year: 3, semester: 'Summer' },
  { year: 4, semester: '1st' },
  { year: 4, semester: '2nd' }
];

// Major subject course types (for summer eligibility check)
const MAJOR_COURSE_TYPES = ['IT', 'IT Elect', 'CAP', 'SP'];

/**
 * Main entry point: Generate complete enrollment recommendation for a student
 * @param {Object} db - Database connection
 * @param {string} studentId - Student ID
 * @returns {Promise<Object>} - Complete enrollment recommendation
 */
async function generateEnrollmentRecommendation(db, studentId) {
  // Step 1: Get student info
  const studentInfo = await getStudentInfo(db, studentId);
  if (!studentInfo) {
    throw new Error('Student not found');
  }

  // Step 2: Get all student grades
  const grades = await getStudentGrades(db, studentId);
  const gradeMap = buildGradeMap(grades);
  const passedSubjects = getPassedSubjects(grades);
  const failedSubjects = getFailedSubjects(grades);

  // Step 3: Get full curriculum
  const allCourses = await getAllCurriculumCourses(db, studentInfo.program_code);

  // Step 4: Determine current progression position
  const progression = determineProgression(allCourses, passedSubjects, failedSubjects, gradeMap);

  // Step 5: Generate recommendations for target semester
  const targetSemesterRecommendation = await generateSemesterRecommendation(
    db, studentInfo, allCourses, gradeMap, passedSubjects, failedSubjects,
    progression.targetYear, progression.targetSemester
  );

  // Step 6: Check summer eligibility
  const summerEligibility = checkSummerEligibility(
    allCourses, passedSubjects, gradeMap, studentInfo
  );

  // Step 7: Build retake list (failed subjects from any semester)
  const retakeList = buildRetakeList(failedSubjects, allCourses);

  // Step 8: Build cross-semester eligible subjects
  // (subjects from earlier semesters not yet taken but now eligible)
  const catchUpSubjects = findCatchUpSubjects(
    allCourses, gradeMap, passedSubjects, studentInfo,
    progression.targetYear, progression.targetSemester
  );

  // Step 9: Calculate academic metrics
  const average = calculateAverage(grades);
  const standing = calculateStanding(grades);

  // Step 10: Build final output
  return {
    student: {
      id: studentId,
      name: studentInfo.name,
      yearLevel: studentInfo.year_level,
      program: studentInfo.program_code,
      studentType: studentInfo.student_type,
      average,
      standing
    },
    progression: {
      currentPosition: progression.currentPosition,
      targetSemester: {
        year: progression.targetYear,
        semester: progression.targetSemester
      },
      canProgressFully: progression.canProgressFully,
      reason: progression.reason
    },
    recommendation: {
      eligibleSubjects: targetSemesterRecommendation.eligible,
      blockedSubjects: targetSemesterRecommendation.blocked,
      retakeRequired: retakeList,
      catchUpSubjects: catchUpSubjects,
      totalEligibleUnits: calculateTotalUnits([
        ...targetSemesterRecommendation.eligible,
        ...retakeList,
        ...catchUpSubjects
      ])
    },
    summerEligibility,
    summary: {
      totalPassed: passedSubjects.length,
      totalFailed: failedSubjects.length,
      eligibleCount: targetSemesterRecommendation.eligible.length,
      blockedCount: targetSemesterRecommendation.blocked.length,
      retakeCount: retakeList.length,
      canEnrollFullLoad: targetSemesterRecommendation.blocked.length === 0 && retakeList.length === 0,
      delayWarning: generateDelayWarning(failedSubjects, progression)
    }
  };
}

/**
 * Build grade map from grades array
 * Handles both snake_case (DB) and camelCase field names
 */
function buildGradeMap(grades) {
  const map = {};
  grades.forEach(g => {
    const code = g.course_code || g.courseCode || g.code || '';
    const grade = parseFloat(g.grade || g.final_grade || g.average_grade || 0);
    if (code) {
      // Keep the HIGHEST grade for each course (handles retakes)
      if (!map[code] || grade > map[code]) {
        map[code] = grade;
      }
    }
  });
  return map;
}

/**
 * Get list of passed subject codes
 */
function getPassedSubjects(grades) {
  return grades
    .filter(g => isPassed(parseFloat(g.grade || g.final_grade || g.average_grade || 0)))
    .map(g => g.course_code || g.courseCode || g.code)
    .filter(Boolean);
}

/**
 * Get list of failed subjects with details
 */
function getFailedSubjects(grades) {
  return grades
    .filter(g => isFailed(parseFloat(g.grade || g.final_grade || g.average_grade || 0)))
    .map(g => ({
      code: g.course_code || g.courseCode || g.code,
      grade: parseFloat(g.grade || g.final_grade || g.average_grade || 0),
      title: g.course_title || g.courseTitle || g.title || ''
    }))
    .filter(s => s.code);
}

/**
 * Determine student's current progression position in the curriculum
 * 
 * Logic:
 * - Walk through SEMESTER_ORDER
 * - Find the last semester where ALL subjects are passed → lastFullyPassedSemester
 * - Find the highest semester where the student has ATTEMPTED any subject → lastAttemptedSemester
 * - Target enrollment semester = NEXT semester after lastAttemptedSemester
 *   (student moves forward, retaking failed subjects alongside new eligible ones)
 * - canProgressFully = true only if NO failed subjects exist
 */
function determineProgression(allCourses, passedSubjects, failedSubjects, gradeMap) {
  let lastFullyPassedSemester = null;
  let lastAttemptedSemester = null;

  for (const sem of SEMESTER_ORDER) {
    const semesterCourses = allCourses.filter(
      c => c.year_level === sem.year && c.semester === sem.semester
    );

    if (semesterCourses.length === 0) continue;

    // Check if student has attempted (taken) any subject in this semester
    const hasAttempted = semesterCourses.some(c => gradeMap[c.code] !== undefined);

    if (hasAttempted) {
      lastAttemptedSemester = sem;

      const allPassed = semesterCourses.every(c => passedSubjects.includes(c.code));
      if (allPassed) {
        lastFullyPassedSemester = sem;
      }
    } else if (lastAttemptedSemester) {
      // We've gone past the last attempted semester, stop looking
      break;
    }
  }

  // Determine target semester: NEXT semester after the last attempted semester
  let targetYear, targetSemester, canProgressFully, reason;

  if (lastAttemptedSemester) {
    const lastIdx = SEMESTER_ORDER.findIndex(s =>
      s.year === lastAttemptedSemester.year && s.semester === lastAttemptedSemester.semester
    );
    const nextIdx = lastIdx + 1;

    if (nextIdx < SEMESTER_ORDER.length) {
      const nextSem = SEMESTER_ORDER[nextIdx];
      targetYear = nextSem.year;
      targetSemester = nextSem.semester;
    } else {
      // Already at last semester
      targetYear = lastAttemptedSemester.year;
      targetSemester = lastAttemptedSemester.semester;
    }

    // Can progress fully only if no failed subjects
    if (failedSubjects.length === 0) {
      canProgressFully = true;
      reason = `All subjects passed through ${formatSemester(lastFullyPassedSemester || lastAttemptedSemester)}. Ready for ${formatSemester({ year: targetYear, semester: targetSemester })}.`;
    } else {
      canProgressFully = false;
      reason = `Has ${failedSubjects.length} failed subject(s) that block some courses. Must retake failed subjects. Eligible subjects in ${formatSemester({ year: targetYear, semester: targetSemester })} will be recommended.`;
    }
  } else {
    // No subjects attempted yet - fresh student
    targetYear = 1;
    targetSemester = '1st';
    canProgressFully = true;
    reason = 'New student. Ready for 1st Year 1st Semester.';
  }

  return {
    lastFullyPassedSemester,
    lastAttemptedSemester,
    targetYear,
    targetSemester,
    canProgressFully,
    reason
  };
}

/**
 * Generate subject recommendations for a specific semester
 */
async function generateSemesterRecommendation(
  db, studentInfo, allCourses, gradeMap, passedSubjects, failedSubjects,
  targetYear, targetSemester
) {
  // Get courses for target semester
  let targetCourses;
  try {
    targetCourses = await getCurriculumCourses(
      db, targetYear, targetSemester, studentInfo.program_code
    );
  } catch (err) {
    // Fallback: filter from allCourses
    targetCourses = allCourses.filter(
      c => c.year_level === targetYear && c.semester === targetSemester
    );
  }

  const eligible = [];
  const blocked = [];

  for (const course of targetCourses) {
    const courseCode = course.code;
    const courseGrade = gradeMap[courseCode];

    // Skip already passed courses
    if (courseGrade !== undefined && isPassed(courseGrade)) {
      continue;
    }

    // Check prerequisite eligibility
    const prereqResult = canTakeCourse(
      courseCode, course.prerequisites, gradeMap,
      { yearLevel: studentInfo.year_level }
    );

    if (prereqResult.canTake) {
      eligible.push({
        code: courseCode,
        title: course.title,
        units: parseFloat(course.units),
        courseType: course.course_type || '',
        prerequisites: course.prerequisites || '',
        reason: prereqResult.reason
      });
    } else {
      blocked.push({
        code: courseCode,
        title: course.title,
        units: parseFloat(course.units),
        courseType: course.course_type || '',
        reason: prereqResult.reason,
        missingPrereqs: prereqResult.missingPrereqs
      });
    }
  }

  return { eligible, blocked };
}

/**
 * Check summer enrollment eligibility
 * 
 * Rules:
 * 1. Must have 3rd year standing (year_level >= 3)
 * 2. Must have passed ALL major (IT, IT Elect) subjects in 3rd year 1st and 2nd semester
 * 3. CAP 101 and SP 101 require "Third Year Standing" which means all 3rd year IT subjects passed
 */
function checkSummerEligibility(allCourses, passedSubjects, gradeMap, studentInfo) {
  const currentYear = studentInfo.year_level || 1;

  // Basic requirement: must be at least 3rd year
  if (currentYear < 3) {
    return {
      eligible: false,
      reason: 'Must have Third Year Standing to enroll in Summer.',
      missingRequirements: ['Third Year Standing'],
      canTakeSummer: false
    };
  }

  // Get all 3rd year major subjects (1st and 2nd semester)
  const thirdYearMajorSubjects = allCourses.filter(c =>
    c.year_level === 3 &&
    (c.semester === '1st' || c.semester === '2nd') &&
    MAJOR_COURSE_TYPES.includes(c.course_type)
  );

  // Check if all 3rd year major subjects are passed
  const missingMajorSubjects = thirdYearMajorSubjects.filter(c => {
    const grade = gradeMap[c.code];
    return grade === undefined || !isPassed(grade);
  });

  if (missingMajorSubjects.length > 0) {
    return {
      eligible: false,
      reason: `Cannot enroll in Summer. Must pass all 3rd Year major subjects first. Missing: ${missingMajorSubjects.map(s => s.code).join(', ')}`,
      missingRequirements: missingMajorSubjects.map(s => ({
        code: s.code,
        title: s.title,
        type: s.course_type
      })),
      canTakeSummer: false
    };
  }

  // Also check if summer courses' direct prerequisites are met
  const summerCourses = allCourses.filter(c => c.year_level === 3 && c.semester === 'Summer');
  const eligibleSummerCourses = [];
  const blockedSummerCourses = [];

  for (const course of summerCourses) {
    const prereqResult = canTakeCourse(
      course.code, course.prerequisites, gradeMap,
      { yearLevel: currentYear }
    );

    if (prereqResult.canTake) {
      eligibleSummerCourses.push({
        code: course.code,
        title: course.title,
        units: parseFloat(course.units)
      });
    } else {
      blockedSummerCourses.push({
        code: course.code,
        title: course.title,
        reason: prereqResult.reason
      });
    }
  }

  return {
    eligible: eligibleSummerCourses.length > 0,
    canTakeSummer: eligibleSummerCourses.length > 0,
    eligibleCourses: eligibleSummerCourses,
    blockedCourses: blockedSummerCourses,
    reason: eligibleSummerCourses.length > 0
      ? 'Eligible for Summer enrollment. All 3rd Year major subjects passed.'
      : 'Not eligible for Summer enrollment.',
    missingRequirements: []
  };
}

/**
 * Build retake list from failed subjects
 * Includes impact analysis (what courses are blocked by each failure)
 */
function buildRetakeList(failedSubjects, allCourses) {
  return failedSubjects.map(failed => {
    // Find courses that depend on this failed subject
    const dependentCourses = getDependentCourses(failed.code, allCourses);

    return {
      code: failed.code,
      title: failed.title || (allCourses.find(c => c.code === failed.code)?.title || ''),
      previousGrade: failed.grade,
      units: parseFloat(allCourses.find(c => c.code === failed.code)?.units || 0),
      priority: dependentCourses.length > 0 ? 'HIGH' : 'MEDIUM',
      blockingCount: dependentCourses.length,
      blockingCourses: dependentCourses.map(d => d.code),
      reason: dependentCourses.length > 0
        ? `Failed (grade: ${failed.grade}). Blocks: ${dependentCourses.map(d => d.code).join(', ')}. MUST retake first.`
        : `Failed (grade: ${failed.grade}). Must retake.`
    };
  }).sort((a, b) => {
    // Sort: HIGH priority first, then by blocking count
    if (a.priority === 'HIGH' && b.priority !== 'HIGH') return -1;
    if (a.priority !== 'HIGH' && b.priority === 'HIGH') return 1;
    return b.blockingCount - a.blockingCount;
  });
}

/**
 * Find subjects from earlier semesters that student hasn't taken yet
 * but is now eligible for (catch-up subjects for irregular students)
 */
function findCatchUpSubjects(allCourses, gradeMap, passedSubjects, studentInfo, targetYear, targetSemester) {
  const targetIdx = SEMESTER_ORDER.findIndex(s =>
    s.year === targetYear && s.semester === targetSemester
  );

  if (targetIdx <= 0) return [];

  const catchUp = [];

  // Look at all semesters BEFORE the target
  for (let i = 0; i < targetIdx; i++) {
    const sem = SEMESTER_ORDER[i];
    const semCourses = allCourses.filter(
      c => c.year_level === sem.year && c.semester === sem.semester
    );

    for (const course of semCourses) {
      // Skip if already passed
      if (passedSubjects.includes(course.code)) continue;

      // Skip if already in gradeMap and passed
      const grade = gradeMap[course.code];
      if (grade !== undefined && isPassed(grade)) continue;

      // Check if now eligible
      const prereqResult = canTakeCourse(
        course.code, course.prerequisites, gradeMap,
        { yearLevel: studentInfo.year_level }
      );

      if (prereqResult.canTake && grade === undefined) {
        // Not taken yet and now eligible
        catchUp.push({
          code: course.code,
          title: course.title,
          units: parseFloat(course.units),
          courseType: course.course_type || '',
          fromSemester: formatSemester(sem),
          reason: `Not yet taken. Now eligible. (${prereqResult.reason})`
        });
      }
    }
  }

  return catchUp;
}

/**
 * Calculate total units from an array of course objects
 */
function calculateTotalUnits(courses) {
  return courses.reduce((sum, c) => sum + (parseFloat(c.units) || 0), 0);
}

/**
 * Generate delay warning based on failures and progression
 */
function generateDelayWarning(failedSubjects, progression) {
  const warnings = [];

  if (failedSubjects.length === 0) {
    return warnings;
  }

  // Check for critical chain failures
  const criticalChainSubjects = ['IT 102', 'IT 103', 'IT 201', 'IT 203', 'IT 205', 'IT 301', 'IT 303', 'IT 304', 'IT 308'];
  const criticalFailures = failedSubjects.filter(f => criticalChainSubjects.includes(f.code));

  if (criticalFailures.length > 0) {
    warnings.push({
      type: 'CRITICAL',
      message: `Critical prerequisite failure(s): ${criticalFailures.map(f => f.code).join(', ')}. This blocks multiple dependent courses and may delay graduation.`,
      affectedCourses: criticalFailures.map(f => f.code)
    });
  }

  if (failedSubjects.length >= 3) {
    warnings.push({
      type: 'GRADUATION_DELAY',
      message: `${failedSubjects.length} failed subject(s). At risk of graduation delay.`,
      affectedCourses: failedSubjects.map(f => f.code)
    });
  }

  if (!progression.canProgressFully) {
    warnings.push({
      type: 'PROGRESSION_BLOCKED',
      message: `Cannot progress fully to ${formatSemester({ year: progression.targetYear, semester: progression.targetSemester })}. Must clear failed prerequisites first.`,
      affectedCourses: []
    });
  }

  return warnings;
}

/**
 * Format semester for display
 */
function formatSemester(sem) {
  if (!sem) return 'Unknown';
  const yearNames = { 1: '1st Year', 2: '2nd Year', 3: '3rd Year', 4: '4th Year' };
  return `${yearNames[sem.year] || sem.year + ' Year'} ${sem.semester} Semester`;
}

// ---- Database helper functions ----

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
    db.query("SHOW TABLES LIKE 'student_grades'", (tableErr, tables) => {
      if (tableErr || tables.length === 0) {
        resolve([]);
        return;
      }

      const sql = `
        SELECT course_code, course_title, grade, units, year, semester, term,
               grade_status, final_grade, average_grade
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
        const fallbackSql = `
          SELECT code, title, units, course_type, prerequisites
          FROM courses
          ORDER BY code
        `;
        db.query(fallbackSql, (fallbackErr, fallbackResults) => {
          if (fallbackErr) resolve([]);
          else resolve(fallbackResults || []);
        });
      } else {
        resolve(results || []);
      }
    });
  });
}

module.exports = {
  generateEnrollmentRecommendation,
  determineProgression,
  checkSummerEligibility,
  buildRetakeList,
  findCatchUpSubjects,
  SEMESTER_ORDER,
  formatSemester
};
