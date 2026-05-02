/**
 * Academic Rules Configuration
 * Jose Maria College Foundation, Inc. - BSIT Curriculum Rules
 */

const ACADEMIC_RULES = {
  // JMC Grading System
  PASSING_GRADE: 75,
  FAILING_GRADE: 74,
  MIN_GRADE: 0,
  MAX_GRADE: 100,

  // Academic Standing Categories
  STANDING: {
    REGULAR: 'Regular',      // All subjects passed, on track with curriculum
    IRREGULAR: 'Irregular',  // Has failed subjects but still progressing
    AT_RISK: 'At Risk',      // Multiple failures or critical prerequisites failed
    PROBATION: 'Probation'   // Academic warning status (severe underperformance)
  },

  // Risk Level Thresholds
  RISK_THRESHOLDS: {
    LOW: { maxFailures: 0, label: 'Low' },
    MEDIUM: { maxFailures: 2, label: 'Medium' },
    HIGH: { maxFailures: 4, label: 'High' },
    CRITICAL: { maxFailures: Infinity, label: 'Critical' }
  },

  // Subject Load Recommendations
  LOAD_RECOMMENDATION: {
    FULL: 'Full Load',       // 18-24 units (no failures or all prerequisites cleared)
    REDUCED: 'Reduced Load', // 12-15 units (has some failures to retake)
    FOCUSED: 'Focused Load'  // 6-9 units (multiple failures, needs concentration)
  },

  // Unit ranges for load recommendations
  LOAD_UNITS: {
    FULL: { min: 18, max: 24 },
    REDUCED: { min: 12, max: 15 },
    FOCUSED: { min: 6, max: 9 }
  },

  // Prerequisite rules
  PREREQUISITE: {
    PASSING_REQUIRED: true,  // Must pass prerequisite (>=75) to take next course
    CONCURRENT_ALLOWED: false // No concurrent enrollment with prerequisites
  }
};

/**
 * Check if a grade is passing
 * @param {number} grade - The grade to check
 * @returns {boolean} - True if grade >= 75
 */
function isPassed(grade) {
  return grade >= ACADEMIC_RULES.PASSING_GRADE;
}

/**
 * Check if a grade is failing
 * @param {number} grade - The grade to check
 * @returns {boolean} - True if grade <= 74
 */
function isFailed(grade) {
  return grade <= ACADEMIC_RULES.FAILING_GRADE;
}

/**
 * Calculate academic standing based on student performance
 * @param {Array} grades - Array of grade objects with courseCode and grade
 * @returns {string} - Standing: Regular, Irregular, At Risk, or Probation
 */
function calculateStanding(grades) {
  if (!grades || grades.length === 0) {
    return ACADEMIC_RULES.STANDING.REGULAR;
  }

  const failedSubjects = grades.filter(g => isFailed(g.grade));
  const failureCount = failedSubjects.length;

  // Check for critical prerequisite failures (IT core subjects)
  const criticalSubjects = ['IT 102', 'IT 103', 'IT 201', 'IT 203', 'IT 205'];
  const criticalFailures = failedSubjects.filter(g => 
    criticalSubjects.some(cs => g.courseCode?.includes(cs))
  );

  if (failureCount >= 5 || criticalFailures.length >= 2) {
    return ACADEMIC_RULES.STANDING.PROBATION;
  }

  if (failureCount >= 3 || criticalFailures.length >= 1) {
    return ACADEMIC_RULES.STANDING.AT_RISK;
  }

  if (failureCount >= 1) {
    return ACADEMIC_RULES.STANDING.IRREGULAR;
  }

  return ACADEMIC_RULES.STANDING.REGULAR;
}

/**
 * Calculate average grade (not GPA - JMC uses average)
 * @param {Array} grades - Array of grade objects
 * @returns {number} - Average grade rounded to 2 decimal places
 */
function calculateAverage(grades) {
  if (!grades || grades.length === 0) {
    return 0;
  }

  const validGrades = grades.filter(g => g.grade !== null && g.grade !== undefined);
  if (validGrades.length === 0) {
    return 0;
  }

  const sum = validGrades.reduce((acc, g) => acc + parseFloat(g.grade), 0);
  return Math.round((sum / validGrades.length) * 100) / 100;
}

/**
 * Calculate risk level based on failure count and patterns
 * @param {Array} grades - Array of grade objects
 * @returns {string} - Risk level: Low, Medium, High, or Critical
 */
function calculateRiskLevel(grades) {
  if (!grades || grades.length === 0) {
    return ACADEMIC_RULES.RISK_THRESHOLDS.LOW.label;
  }

  const failedSubjects = grades.filter(g => isFailed(g.grade));
  const failureCount = failedSubjects.length;

  // Check for repeated failures in same subject
  const courseFailures = {};
  failedSubjects.forEach(g => {
    courseFailures[g.courseCode] = (courseFailures[g.courseCode] || 0) + 1;
  });
  const repeatedFailures = Object.values(courseFailures).filter(c => c > 1).length;

  // Critical chain subjects
  const criticalSubjects = ['IT 102', 'IT 103', 'IT 201', 'IT 203', 'IT 205', 'IT 301'];
  const criticalFailures = failedSubjects.filter(g => 
    criticalSubjects.some(cs => g.courseCode?.includes(cs))
  );

  if (failureCount >= 5 || repeatedFailures >= 2 || criticalFailures.length >= 2) {
    return ACADEMIC_RULES.RISK_THRESHOLDS.CRITICAL.label;
  }

  if (failureCount >= 3 || repeatedFailures >= 1 || criticalFailures.length >= 1) {
    return ACADEMIC_RULES.RISK_THRESHOLDS.HIGH.label;
  }

  if (failureCount >= 1) {
    return ACADEMIC_RULES.RISK_THRESHOLDS.MEDIUM.label;
  }

  return ACADEMIC_RULES.RISK_THRESHOLDS.LOW.label;
}

/**
 * Recommend subject load based on student standing and failures
 * @param {string} standing - Academic standing
 * @param {number} failureCount - Number of failed subjects
 * @returns {string} - Load recommendation
 */
function recommendLoad(standing, failureCount) {
  if (standing === ACADEMIC_RULES.STANDING.PROBATION || failureCount >= 4) {
    return ACADEMIC_RULES.LOAD_RECOMMENDATION.FOCUSED;
  }

  if (standing === ACADEMIC_RULES.STANDING.AT_RISK || failureCount >= 2) {
    return ACADEMIC_RULES.LOAD_RECOMMENDATION.REDUCED;
  }

  if (standing === ACADEMIC_RULES.STANDING.IRREGULAR || failureCount === 1) {
    return ACADEMIC_RULES.LOAD_RECOMMENDATION.REDUCED;
  }

  return ACADEMIC_RULES.LOAD_RECOMMENDATION.FULL;
}

module.exports = {
  ACADEMIC_RULES,
  isPassed,
  isFailed,
  calculateStanding,
  calculateAverage,
  calculateRiskLevel,
  recommendLoad
};
