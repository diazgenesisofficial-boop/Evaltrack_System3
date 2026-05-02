/**
 * Enrollment Engine - Unit Tests
 * Tests the complete workflow: grade input → validation → prerequisite check → enrollment recommendation
 * 
 * Run: node server/services/testEnrollmentEngine.js
 */

const {
  determineProgression,
  checkSummerEligibility,
  buildRetakeList,
  findCatchUpSubjects,
  formatSemester,
  SEMESTER_ORDER
} = require('./enrollmentEngine');
const { isPassed, isFailed } = require('../utils/academicRules');
const { canTakeCourse, parsePrerequisites } = require('./prerequisiteService');

// ---- Mock curriculum data (from BSIT curriculum) ----
const ALL_COURSES = [
  // 1st Year 1st Sem
  { code: 'GE 10', title: 'Environmental Science', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'GE 11', title: 'The Entrepreneurial Mind', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'GE 4', title: 'Readings in Philippine History', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'GE 5', title: 'The Contemporary World', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'GE 9', title: 'Life and Works of Rizal', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'IT 101', title: 'Introduction to Computing', units: 3.0, course_type: 'IT', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'IT 102', title: 'Computer Programming 1', units: 3.0, course_type: 'IT', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'NSTP 1', title: 'National Service Training Program I', units: 3.0, course_type: 'NSTP', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'PE 1', title: 'Physical Education 1', units: 2.0, course_type: 'PE', prerequisites: null, year_level: 1, semester: '1st' },
  { code: 'SF 1', title: 'Student Formation 1', units: 1.0, course_type: 'SF', prerequisites: null, year_level: 1, semester: '1st' },

  // 1st Year 2nd Sem
  { code: 'GE 1', title: 'Understanding the Self', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '2nd' },
  { code: 'GE 2', title: 'Mathematics in the Modern World', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '2nd' },
  { code: 'GE 3', title: 'Purposive Communication', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 1, semester: '2nd' },
  { code: 'IT 103', title: 'Computer Programming 2', units: 3.0, course_type: 'IT', prerequisites: 'IT 102', year_level: 1, semester: '2nd' },
  { code: 'IT 104', title: 'Introduction to HCI', units: 3.0, course_type: 'IT', prerequisites: 'IT 101', year_level: 1, semester: '2nd' },
  { code: 'IT 105', title: 'Discrete Mathematics 1', units: 3.0, course_type: 'IT', prerequisites: 'IT 102', year_level: 1, semester: '2nd' },
  { code: 'NSTP 2', title: 'National Service Training Program II', units: 3.0, course_type: 'NSTP', prerequisites: 'NSTP 1', year_level: 1, semester: '2nd' },
  { code: 'PE 2', title: 'Physical Education 2', units: 2.0, course_type: 'PE', prerequisites: 'PE 1', year_level: 1, semester: '2nd' },
  { code: 'SF 2', title: 'Student Formation 2', units: 1.0, course_type: 'SF', prerequisites: 'SF 1', year_level: 1, semester: '2nd' },

  // 2nd Year 1st Sem
  { code: 'GE 6', title: 'Art Appreciation', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 2, semester: '1st' },
  { code: 'GE 7', title: 'Science, Technology and Society', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 2, semester: '1st' },
  { code: 'GE 8', title: 'Ethics', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 2, semester: '1st' },
  { code: 'IT 201', title: 'Data Structures and Algorithms', units: 3.0, course_type: 'IT', prerequisites: 'IT 103', year_level: 2, semester: '1st' },
  { code: 'IT 202', title: 'Networking 1', units: 3.0, course_type: 'IT', prerequisites: 'IT 101', year_level: 2, semester: '1st' },
  { code: 'IT Elect 1', title: 'Object-Oriented Programming', units: 3.0, course_type: 'IT Elect', prerequisites: 'IT 103', year_level: 2, semester: '1st' },
  { code: 'IT Elect 2', title: 'Platform Technologies', units: 3.0, course_type: 'IT Elect', prerequisites: 'IT 101', year_level: 2, semester: '1st' },
  { code: 'PE 3', title: 'Physical Education 3', units: 2.0, course_type: 'PE', prerequisites: 'PE 2', year_level: 2, semester: '1st' },
  { code: 'SF 3', title: 'Student Formation 3', units: 1.0, course_type: 'SF', prerequisites: 'SF 1', year_level: 2, semester: '1st' },

  // 2nd Year 2nd Sem
  { code: 'IT 203', title: 'Information Management', units: 3.0, course_type: 'IT', prerequisites: null, year_level: 2, semester: '2nd' },
  { code: 'IT 204', title: 'Quantitative Methods', units: 3.0, course_type: 'IT', prerequisites: null, year_level: 2, semester: '2nd' },
  { code: 'IT 205', title: 'Integrative Programming & Technologies', units: 3.0, course_type: 'IT', prerequisites: null, year_level: 2, semester: '2nd' },
  { code: 'IT 206', title: 'Networking 2', units: 3.0, course_type: 'IT', prerequisites: 'IT 103', year_level: 2, semester: '2nd' },
  { code: 'IT 207', title: 'Multimedia', units: 3.0, course_type: 'IT', prerequisites: 'IT 101', year_level: 2, semester: '2nd' },
  { code: 'IT Elect 3', title: 'Web Systems and Technologies 1', units: 3.0, course_type: 'IT Elect', prerequisites: 'IT 103', year_level: 2, semester: '2nd' },
  { code: 'PE 4', title: 'Physical Education 4', units: 3.0, course_type: 'PE', prerequisites: 'IT 101', year_level: 2, semester: '2nd' },
  { code: 'SF 4', title: 'Student Formation 4', units: 1.0, course_type: 'SF', prerequisites: null, year_level: 2, semester: '2nd' },

  // 3rd Year 1st Sem
  { code: 'GE 12', title: 'Reading Visual Art', units: 3.0, course_type: 'GE', prerequisites: null, year_level: 3, semester: '1st' },
  { code: 'IT 301', title: 'Advanced Database Systems', units: 3.0, course_type: 'IT', prerequisites: 'IT 203', year_level: 3, semester: '1st' },
  { code: 'IT 302', title: 'System Integration and Architecture', units: 3.0, course_type: 'IT', prerequisites: 'IT 203', year_level: 3, semester: '1st' },
  { code: 'IT 303', title: 'Event-Driven Programming', units: 3.0, course_type: 'IT', prerequisites: 'IT 203', year_level: 3, semester: '1st' },
  { code: 'IT 304', title: 'Information Assurance and Security 1', units: 3.0, course_type: 'IT', prerequisites: 'IT 205', year_level: 3, semester: '1st' },
  { code: 'IT 305', title: 'Mobile Application Development', units: 3.0, course_type: 'IT', prerequisites: 'IT 206', year_level: 3, semester: '1st' },
  { code: 'IT 306', title: 'Game Development', units: 3.0, course_type: 'IT', prerequisites: 'IT 205', year_level: 3, semester: '1st' },
  { code: 'IT 307', title: 'Web Systems and Technologies 2', units: 3.0, course_type: 'IT', prerequisites: null, year_level: 3, semester: '1st' },
  { code: 'SF 5', title: 'Student Formation 5', units: 1.0, course_type: 'SF', prerequisites: 'SF 1', year_level: 3, semester: '1st' },

  // 3rd Year 2nd Sem
  { code: 'IT 308', title: 'Information Assurance and Security 2', units: 3.0, course_type: 'IT', prerequisites: 'IT 304', year_level: 3, semester: '2nd' },
  { code: 'IT 309', title: 'Application Development & Emerging Technologies', units: 3.0, course_type: 'IT', prerequisites: 'IT 303', year_level: 3, semester: '2nd' },
  { code: 'IT 310', title: 'Data Science and Analytics', units: 3.0, course_type: 'IT', prerequisites: 'IT 301', year_level: 3, semester: '2nd' },
  { code: 'IT 311', title: 'Technopreneurship', units: 3.0, course_type: 'IT', prerequisites: null, year_level: 3, semester: '2nd' },
  { code: 'IT 312', title: 'Embedded Systems', units: 3.0, course_type: 'IT', prerequisites: 'IT 303', year_level: 3, semester: '2nd' },
  { code: 'IT Elect 4', title: 'System Integration and Architecture 2', units: 3.0, course_type: 'IT Elect', prerequisites: 'IT 302', year_level: 3, semester: '2nd' },
  { code: 'SF 6', title: 'Student Formation 6', units: 1.0, course_type: 'SF', prerequisites: 'SF 1', year_level: 3, semester: '2nd' },

  // Summer
  { code: 'CAP 101', title: 'Capstone Project & Research 1', units: 3.0, course_type: 'CAP', prerequisites: 'Third Year Standing', year_level: 3, semester: 'Summer' },
  { code: 'SP 101', title: 'Social and Professional Issues', units: 3.0, course_type: 'SP', prerequisites: 'Third Year Standing', year_level: 3, semester: 'Summer' },

  // 4th Year 1st Sem
  { code: 'CAP 102', title: 'Capstone Project & Research 2', units: 3.0, course_type: 'CAP', prerequisites: 'CAP 101', year_level: 4, semester: '1st' },
  { code: 'IT 401', title: 'Systems Administration and Maintenance', units: 3.0, course_type: 'IT', prerequisites: 'IT 308', year_level: 4, semester: '1st' },
  { code: 'SWT 101', title: 'ICT Seminar & Workshop', units: 3.0, course_type: 'SWT', prerequisites: null, year_level: 4, semester: '1st' },

  // 4th Year 2nd Sem
  { code: 'PRAC 101', title: 'Practicum (486 Hours)', units: 6.0, course_type: 'PRAC', prerequisites: 'CAP 101, IT 308', year_level: 4, semester: '2nd' }
];

// ---- Test Cases ----

let testsPassed = 0;
let testsFailed = 0;

function assert(condition, testName) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    testsPassed++;
  } else {
    console.log(`  ❌ FAIL: ${testName}`);
    testsFailed++;
  }
}

function assertEqual(actual, expected, testName) {
  if (actual === expected) {
    console.log(`  ✅ PASS: ${testName}`);
    testsPassed++;
  } else {
    console.log(`  ❌ FAIL: ${testName} (expected: ${expected}, got: ${actual})`);
    testsFailed++;
  }
}

// ========================================
// TEST 1: Passing grade validation
// ========================================
console.log('\n📚 TEST 1: Passing Grade Validation');
console.log('='.repeat(50));

assert(isPassed(75), 'Grade 75 is passing');
assert(isPassed(80), 'Grade 80 is passing');
assert(isPassed(100), 'Grade 100 is passing');
assert(!isPassed(74), 'Grade 74 is NOT passing');
assert(!isPassed(65), 'Grade 65 is NOT passing');
assert(isFailed(74), 'Grade 74 is failing');
assert(isFailed(65), 'Grade 65 is failing');
assert(!isFailed(75), 'Grade 75 is NOT failing');

// ========================================
// TEST 2: Prerequisite parsing
// ========================================
console.log('\n📚 TEST 2: Prerequisite Parsing');
console.log('='.repeat(50));

assert(parsePrerequisites(null).length === 0, 'null prerequisites → empty array');
assert(parsePrerequisites('-').length === 0, '"-" prerequisites → empty array');
assert(parsePrerequisites('IT 102').length === 1, '"IT 102" → ["IT 102"]');
assert(parsePrerequisites('IT 102').includes('IT 102'), '"IT 102" contains IT 102');
assert(parsePrerequisites('CAP 101, IT 308').length === 2, '"CAP 101, IT 308" → 2 items');
assert(parsePrerequisites('Third Year Standing')[0] === 'STANDING_3', '"Third Year Standing" → STANDING_3');

// ========================================
// TEST 3: canTakeCourse - prerequisite checking
// ========================================
console.log('\n📚 TEST 3: Prerequisite Checking (canTakeCourse)');
console.log('='.repeat(50));

// IT 103 requires IT 102
const result1 = canTakeCourse('IT 103', 'IT 102', { 'IT 102': 80 }, { yearLevel: 1 });
assert(result1.canTake, 'IT 103: can take when IT 102 passed (80)');

const result2 = canTakeCourse('IT 103', 'IT 102', { 'IT 102': 70 }, { yearLevel: 1 });
assert(!result2.canTake, 'IT 103: CANNOT take when IT 102 failed (70)');

const result3 = canTakeCourse('IT 103', 'IT 102', {}, { yearLevel: 1 });
assert(!result3.canTake, 'IT 103: CANNOT take when IT 102 not taken');

// No prerequisites
const result4 = canTakeCourse('GE 10', null, {}, { yearLevel: 1 });
assert(result4.canTake, 'GE 10: can take (no prerequisites)');

// PRAC 101 requires CAP 101 AND IT 308
const result5 = canTakeCourse('PRAC 101', 'CAP 101, IT 308', { 'CAP 101': 85, 'IT 308': 80 }, { yearLevel: 4 });
assert(result5.canTake, 'PRAC 101: can take when both CAP 101 and IT 308 passed');

const result6 = canTakeCourse('PRAC 101', 'CAP 101, IT 308', { 'CAP 101': 85 }, { yearLevel: 4 });
assert(!result6.canTake, 'PRAC 101: CANNOT take when only CAP 101 passed (missing IT 308)');

const result7 = canTakeCourse('PRAC 101', 'CAP 101, IT 308', { 'IT 308': 80 }, { yearLevel: 4 });
assert(!result7.canTake, 'PRAC 101: CANNOT take when only IT 308 passed (missing CAP 101)');

// CAP 101 requires Third Year Standing
const result8 = canTakeCourse('CAP 101', 'Third Year Standing', {}, { yearLevel: 3 });
assert(result8.canTake, 'CAP 101: can take when 3rd year standing');

const result9 = canTakeCourse('CAP 101', 'Third Year Standing', {}, { yearLevel: 2 });
assert(!result9.canTake, 'CAP 101: CANNOT take when only 2nd year');

// ========================================
// TEST 4: Auto-progression logic
// ========================================
console.log('\n📚 TEST 4: Auto-Progression Logic (determineProgression)');
console.log('='.repeat(50));

// Case 1: Student passed ALL 1st Year 1st Sem → should target 1st Year 2nd Sem
const passed1stYear1stSem = [
  'GE 10', 'GE 11', 'GE 4', 'GE 5', 'GE 9', 'IT 101', 'IT 102', 'NSTP 1', 'PE 1', 'SF 1'
];
const gradeMap1 = {};
passed1stYear1stSem.forEach(code => { gradeMap1[code] = 80; });

const prog1 = determineProgression(ALL_COURSES, passed1stYear1stSem, [], gradeMap1);
assertEqual(prog1.targetYear, 1, 'All 1st Year 1st Sem passed → target year = 1');
assertEqual(prog1.targetSemester, '2nd', 'All 1st Year 1st Sem passed → target semester = 2nd');
assert(prog1.canProgressFully, 'All 1st Year 1st Sem passed → canProgressFully = true');

// Case 2: Student failed IT 102 in 1st Year 1st Sem → still targets 1st Year 2nd Sem but can't progress fully
const gradeMap2 = { ...gradeMap1, 'IT 102': 70 }; // Failed IT 102
const passed2 = passed1stYear1stSem.filter(c => c !== 'IT 102');
const failed2 = [{ code: 'IT 102', grade: 70, title: 'Computer Programming 1' }];

const prog2 = determineProgression(ALL_COURSES, passed2, failed2, gradeMap2);
assertEqual(prog2.targetYear, 1, 'Failed IT 102 → target year = 1');
assertEqual(prog2.targetSemester, '2nd', 'Failed IT 102 → target semester = 2nd');
assert(!prog2.canProgressFully, 'Failed IT 102 → canProgressFully = false');

// Case 3: Student passed ALL through 2nd Year 1st Sem → target 2nd Year 2nd Sem
const passedThrough2ndYear1st = [
  ...passed1stYear1stSem,
  'GE 1', 'GE 2', 'GE 3', 'IT 103', 'IT 104', 'IT 105', 'NSTP 2', 'PE 2', 'SF 2',
  'GE 6', 'GE 7', 'GE 8', 'IT 201', 'IT 202', 'IT Elect 1', 'IT Elect 2', 'PE 3', 'SF 3'
];
const gradeMap3 = {};
passedThrough2ndYear1st.forEach(code => { gradeMap3[code] = 82; });

const prog3 = determineProgression(ALL_COURSES, passedThrough2ndYear1st, [], gradeMap3);
assertEqual(prog3.targetYear, 2, 'All through 2nd Year 1st Sem passed → target year = 2');
assertEqual(prog3.targetSemester, '2nd', 'All through 2nd Year 1st Sem passed → target semester = 2nd');

// Case 4: Student passed ALL through 3rd Year 2nd Sem → target Summer
const passedThrough3rdYear2nd = [
  ...passedThrough2ndYear1st,
  'IT 203', 'IT 204', 'IT 205', 'IT 206', 'IT 207', 'IT Elect 3', 'PE 4', 'SF 4',
  'GE 12', 'IT 301', 'IT 302', 'IT 303', 'IT 304', 'IT 305', 'IT 306', 'IT 307', 'SF 5',
  'IT 308', 'IT 309', 'IT 310', 'IT 311', 'IT 312', 'IT Elect 4', 'SF 6'
];
const gradeMap4 = {};
passedThrough3rdYear2nd.forEach(code => { gradeMap4[code] = 85; });

const prog4 = determineProgression(ALL_COURSES, passedThrough3rdYear2nd, [], gradeMap4);
assertEqual(prog4.targetYear, 3, 'All through 3rd Year 2nd Sem passed → target year = 3');
assertEqual(prog4.targetSemester, 'Summer', 'All through 3rd Year 2nd Sem passed → target semester = Summer');

// ========================================
// TEST 5: Summer eligibility
// ========================================
console.log('\n📚 TEST 5: Summer Enrollment Eligibility');
console.log('='.repeat(50));

// Case 1: 2nd year student → NOT eligible for summer
const summerTest1 = checkSummerEligibility(ALL_COURSES, [], {}, { year_level: 2 });
assert(!summerTest1.canTakeSummer, '2nd year student → NOT eligible for summer');

// Case 2: 3rd year student with ALL major subjects passed → eligible
const summerPassed = [
  'IT 201', 'IT 202', 'IT Elect 1', 'IT Elect 2',  // 2nd Year 1st Sem IT
  'IT 203', 'IT 204', 'IT 205', 'IT 206', 'IT 207', 'IT Elect 3',  // 2nd Year 2nd Sem IT
  'IT 301', 'IT 302', 'IT 303', 'IT 304', 'IT 305', 'IT 306', 'IT 307',  // 3rd Year 1st Sem IT
  'IT 308', 'IT 309', 'IT 310', 'IT 311', 'IT 312', 'IT Elect 4'  // 3rd Year 2nd Sem IT
];
const summerGradeMap = {};
summerPassed.forEach(code => { summerGradeMap[code] = 85; });

const summerTest2 = checkSummerEligibility(ALL_COURSES, summerPassed, summerGradeMap, { year_level: 3 });
assert(summerTest2.canTakeSummer, '3rd year + all major IT subjects passed → eligible for summer');

// Case 3: 3rd year student with MISSING major subject → NOT eligible
const summerGradeMap3 = { ...summerGradeMap };
delete summerGradeMap3['IT 308']; // Missing IT 308
const summerPassed3 = summerPassed.filter(c => c !== 'IT 308');

const summerTest3 = checkSummerEligibility(ALL_COURSES, summerPassed3, summerGradeMap3, { year_level: 3 });
assert(!summerTest3.canTakeSummer, '3rd year + missing IT 308 → NOT eligible for summer');

// ========================================
// TEST 6: Retake list with blocking analysis
// ========================================
console.log('\n📚 TEST 6: Retake List with Blocking Analysis');
console.log('='.repeat(50));

const failedIT102 = [{ code: 'IT 102', grade: 70, title: 'Computer Programming 1' }];
const retakeList = buildRetakeList(failedIT102, ALL_COURSES);

assert(retakeList.length === 1, '1 failed subject → 1 retake item');
assertEqual(retakeList[0].code, 'IT 102', 'Retake code = IT 102');
assertEqual(retakeList[0].priority, 'HIGH', 'IT 102 is HIGH priority (blocks dependents)');
assert(retakeList[0].blockingCount > 0, 'IT 102 has blocking dependents');
assert(retakeList[0].blockingCourses.includes('IT 103'), 'IT 102 blocks IT 103');
assert(retakeList[0].blockingCourses.includes('IT 105'), 'IT 102 blocks IT 105');

// ========================================
// TEST 7: 4th Year strict validation
// ========================================
console.log('\n📚 TEST 7: 4th Year Strict Validation');
console.log('='.repeat(50));

// CAP 102 requires CAP 101
const cap102Result1 = canTakeCourse('CAP 102', 'CAP 101', {}, { yearLevel: 4 });
assert(!cap102Result1.canTake, 'CAP 102: CANNOT take without CAP 101');

const cap102Result2 = canTakeCourse('CAP 102', 'CAP 101', { 'CAP 101': 85 }, { yearLevel: 4 });
assert(cap102Result2.canTake, 'CAP 102: CAN take with CAP 101 passed');

// IT 401 requires IT 308
const it401Result1 = canTakeCourse('IT 401', 'IT 308', {}, { yearLevel: 4 });
assert(!it401Result1.canTake, 'IT 401: CANNOT take without IT 308');

const it401Result2 = canTakeCourse('IT 401', 'IT 308', { 'IT 308': 80 }, { yearLevel: 4 });
assert(it401Result2.canTake, 'IT 401: CAN take with IT 308 passed');

// PRAC 101 requires BOTH CAP 101 AND IT 308
const prac1 = canTakeCourse('PRAC 101', 'CAP 101, IT 308', { 'CAP 101': 85 }, { yearLevel: 4 });
assert(!prac1.canTake, 'PRAC 101: CANNOT take with only CAP 101 (missing IT 308)');

const prac2 = canTakeCourse('PRAC 101', 'CAP 101, IT 308', { 'IT 308': 80 }, { yearLevel: 4 });
assert(!prac2.canTake, 'PRAC 101: CANNOT take with only IT 308 (missing CAP 101)');

const prac3 = canTakeCourse('PRAC 101', 'CAP 101, IT 308', { 'CAP 101': 85, 'IT 308': 80 }, { yearLevel: 4 });
assert(prac3.canTake, 'PRAC 101: CAN take with both CAP 101 and IT 308 passed');

// ========================================
// TEST 8: Semester order
// ========================================
console.log('\n📚 TEST 8: Semester Order');
console.log('='.repeat(50));

assertEqual(SEMESTER_ORDER.length, 9, '9 semesters in BSIT curriculum');
assertEqual(SEMESTER_ORDER[0].year, 1, 'First semester is 1st Year');
assertEqual(SEMESTER_ORDER[0].semester, '1st', 'First semester is 1st');
assertEqual(SEMESTER_ORDER[6].semester, 'Summer', '7th position is Summer');
assertEqual(SEMESTER_ORDER[7].year, 4, '8th position is 4th Year');
assertEqual(SEMESTER_ORDER[8].semester, '2nd', 'Last position is 2nd semester');

// ========================================
// Summary
// ========================================
console.log('\n' + '='.repeat(50));
console.log(`📊 RESULTS: ${testsPassed} passed, ${testsFailed} failed`);
console.log('='.repeat(50));

if (testsFailed > 0) {
  process.exit(1);
} else {
  console.log('🎉 All tests passed! Enrollment engine is working correctly.');
  process.exit(0);
}
