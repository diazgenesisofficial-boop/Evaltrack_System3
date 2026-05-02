/**
 * Curriculum Service
 * Handles curriculum data access and retrieval
 */

/**
 * Get curriculum courses for a specific year and semester
 * @param {Object} db - Database connection
 * @param {number} yearLevel - Year level (1-4)
 * @param {string} semester - Semester ('1st', '2nd', 'Summer')
 * @param {string} program - Program code (default: 'BSIT')
 * @returns {Promise<Array>} - Array of course objects
 */
async function getCurriculumCourses(db, yearLevel, semester, program = 'BSIT') {
  return new Promise((resolve, reject) => {
    // Use new schema with curricula table
    const query = `
      SELECT 
        c.code,
        c.title,
        c.units,
        c.prerequisites,
        cc.year_level,
        cc.semester,
        cc.sequence_order
      FROM curriculum_courses cc
      JOIN courses c ON cc.course_code = c.code
      JOIN curricula cur ON cc.curriculum_id = cur.id
      WHERE cc.year_level = ? 
        AND cc.semester = ?
        AND cur.program_code = ?
        AND cur.is_active = 1
      ORDER BY cc.sequence_order, c.code
    `;

    db.query(query, [yearLevel, semester, program], (err, results) => {
      if (err) {
        // Fallback to old schema if new schema fails
        const fallbackQuery = `
          SELECT 
            c.code,
            c.title,
            c.units,
            c.prerequisites,
            cc.year_level,
            cc.semester,
            cc.sequence_order
          FROM curriculum_courses cc
          JOIN courses c ON cc.course_code = c.code
          WHERE cc.year_level = ? 
            AND cc.semester = ?
            AND cc.program = ?
          ORDER BY cc.sequence_order, c.code
        `;
        db.query(fallbackQuery, [yearLevel, semester, program], (fallbackErr, fallbackResults) => {
          if (fallbackErr) reject(fallbackErr);
          else resolve(fallbackResults || []);
        });
      } else {
        resolve(results || []);
      }
    });
  });
}

/**
 * Get all courses in the curriculum
 * @param {Object} db - Database connection
 * @param {string} program - Program code (default: 'BSIT')
 * @returns {Promise<Array>} - Array of all course objects
 */
async function getAllCourses(db, program = 'BSIT') {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT 
        c.code,
        c.title,
        c.units,
        c.prerequisites,
        c.course_type,
        cc.year_level,
        cc.semester
      FROM courses c
      LEFT JOIN curriculum_courses cc ON c.code = cc.course_code
      LEFT JOIN curricula cur ON cc.curriculum_id = cur.id AND cur.program_code = ? AND cur.is_active = 1
      ORDER BY cc.year_level, cc.semester, c.code
    `;

    db.query(query, [program], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results || []);
      }
    });
  });
}

/**
 * Get course details by code
 * @param {Object} db - Database connection
 * @param {string} courseCode - Course code
 * @returns {Promise<Object>} - Course object or null
 */
async function getCourseByCode(db, courseCode) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT 
        c.code,
        c.title,
        c.units,
        c.prerequisites,
        c.course_type,
        cc.year_level,
        cc.semester
      FROM courses c
      LEFT JOIN curriculum_courses cc ON c.code = cc.course_code
      WHERE c.code = ?
      LIMIT 1
    `;

    db.query(query, [courseCode], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results && results.length > 0 ? results[0] : null);
      }
    });
  });
}

/**
 * Get full curriculum structure organized by year and semester
 * @param {Object} db - Database connection
 * @param {string} program - Program code (default: 'BSIT')
 * @returns {Promise<Object>} - Structured curriculum object
 */
async function getFullCurriculum(db, program = 'BSIT') {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT 
        c.code,
        c.title,
        c.units,
        c.prerequisites,
        c.course_type,
        cc.year_level,
        cc.semester
      FROM curriculum_courses cc
      JOIN courses c ON cc.course_code = c.code
      JOIN curricula cur ON cc.curriculum_id = cur.id
      WHERE cur.program_code = ? AND cur.is_active = 1
      ORDER BY cc.year_level, 
        CASE cc.semester 
          WHEN '1st' THEN 1 
          WHEN '2nd' THEN 2 
          WHEN 'Summer' THEN 3 
        END,
        cc.sequence_order
    `;

    db.query(query, [program], (err, results) => {
      if (err) {
        reject(err);
        return;
      }

      // Structure by year and semester
      const curriculum = {
        program,
        years: {}
      };

      results.forEach(course => {
        const year = course.year_level;
        const sem = course.semester;

        if (!curriculum.years[year]) {
          curriculum.years[year] = {};
        }

        if (!curriculum.years[year][sem]) {
          curriculum.years[year][sem] = [];
        }

        curriculum.years[year][sem].push({
          code: course.code,
          title: course.title,
          units: parseFloat(course.units),
          prerequisites: course.prerequisites,
          courseType: course.course_type
        });
      });

      resolve(curriculum);
    });
  });
}

/**
 * Get courses that have a specific course as prerequisite
 * @param {Object} db - Database connection
 * @param {string} courseCode - Course code
 * @returns {Promise<Array>} - Array of dependent courses
 */
async function getDependentCourses(db, courseCode) {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT code, title, units, prerequisites
      FROM courses
      WHERE prerequisites LIKE ?
    `;

    db.query(query, [`%${courseCode}%`], (err, results) => {
      if (err) {
        reject(err);
      } else {
        // Filter to only include courses where this is actually a prerequisite
        // (not just a substring match)
        const dependents = results.filter(course => {
          const prereqs = course.prerequisites || '';
          const prereqList = prereqs.split(',').map(p => p.trim());
          return prereqList.includes(courseCode);
        });
        resolve(dependents);
      }
    });
  });
}

/**
 * Get total units for a semester
 * @param {Object} db - Database connection
 * @param {number} yearLevel - Year level
 * @param {string} semester - Semester
 * @param {string} program - Program code
 * @returns {Promise<number>} - Total units
 */
async function getSemesterUnits(db, yearLevel, semester, program = 'BSIT') {
  return new Promise((resolve, reject) => {
    const query = `
      SELECT SUM(c.units) as total_units
      FROM curriculum_courses cc
      JOIN courses c ON cc.course_code = c.code
      JOIN curricula cur ON cc.curriculum_id = cur.id
      WHERE cc.year_level = ? 
        AND cc.semester = ?
        AND cur.program_code = ?
        AND cur.is_active = 1
    `;

    db.query(query, [yearLevel, semester, program], (err, results) => {
      if (err) {
        reject(err);
      } else {
        resolve(results[0]?.total_units || 0);
      }
    });
  });
}

module.exports = {
  getCurriculumCourses,
  getAllCourses,
  getCourseByCode,
  getFullCurriculum,
  getDependentCourses,
  getSemesterUnits
};
