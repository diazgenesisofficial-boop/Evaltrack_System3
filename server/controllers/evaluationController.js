/**
 * Evaluation Controller
 * Handles evaluation-related HTTP requests
 */

const evaluationService = require('../services/evaluationService');
const enhancedEvaluationService = require('../services/enhancedEvaluationService');
const enrollmentEngine = require('../services/enrollmentEngine');
const aiService = require('../services/aiService');
const { logAudit } = require('../middleware/auth');

/**
 * Run full evaluation for a student
 * POST /api/evaluation/run
 */
async function runEvaluation(req, res) {
  try {
    const { studentId, targetYear, targetSemester } = req.body;
    const db = req.app.locals.db;

    if (!studentId) {
      return res.status(400).json({ error: 'Student ID is required' });
    }

    // Get student info to determine defaults
    const studentInfo = await evaluationService.getStudentInfo(db, studentId);
    if (!studentInfo) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const targetY = targetYear || studentInfo.year_level;
    const targetS = targetSemester || '1st';

    // Check if already evaluated to prevent duplicates
    const alreadyEvaluated = await enhancedEvaluationService.hasBeenEvaluated(
      db, studentId, targetY, targetS
    );

    if (alreadyEvaluated) {
      return res.status(409).json({ 
        error: 'Student already evaluated',
        message: `Student ${studentId} has already been evaluated for ${targetY} ${targetS} semester`,
        alreadyEvaluated: true
      });
    }

    // Run enhanced evaluation with accurate recommendations
    const evaluation = await enhancedEvaluationService.generateAccurateRecommendations(
      db, 
      studentId, 
      targetY, 
      targetS
    );

    // Generate AI insights
    const aiInsights = await aiService.generateEvaluationInsights(evaluation);

    // Combine results
    const result = {
      ...evaluation,
      aiInsights,
      evaluationDate: new Date().toISOString(),
      evaluator: req.user?.name || 'System'
    };

    // Log audit
    if (req.user) {
      await logAudit(db, {
        userId: req.user.id,
        action: 'EVALUATE_STUDENT',
        targetId: studentId,
        details: { 
          targetYear: targetY,
          targetSemester: targetS,
          recommendationsCount: result.summary.totalRecommendedUnits
        }
      }).catch(err => console.error('[Audit] Failed to log:', err));
    }

    res.json(result);

  } catch (error) {
    console.error('[EvaluationController] Run evaluation error:', error);
    res.status(500).json({ 
      error: 'Failed to run evaluation',
      message: error.message 
    });
  }
}

/**
 * Get basic student evaluation
 * GET /api/evaluation/student/:studentId
 */
async function getStudentEvaluation(req, res) {
  try {
    const { studentId } = req.params;
    const db = req.app.locals.db;

    const evaluation = await evaluationService.evaluateStudent(db, studentId);
    res.json(evaluation);

  } catch (error) {
    console.error('[EvaluationController] Get evaluation error:', error);
    res.status(500).json({ 
      error: 'Failed to get evaluation',
      message: error.message 
    });
  }
}

/**
 * Get next semester load
 * GET /api/evaluation/load/:studentId
 */
async function getNextSemesterLoad(req, res) {
  try {
    const { studentId } = req.params;
    const { year, semester } = req.query;
    const db = req.app.locals.db;

    // Get student info to determine defaults
    const studentInfo = await evaluationService.getStudentInfo(db, studentId);
    if (!studentInfo) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const targetYear = year ? parseInt(year) : studentInfo.year_level;
    const targetSemester = semester || '1st';

    const load = await evaluationService.generateNextSemesterLoad(
      db, 
      studentId, 
      targetYear, 
      targetSemester
    );

    res.json(load);

  } catch (error) {
    console.error('[EvaluationController] Get load error:', error);
    res.status(500).json({ 
      error: 'Failed to get semester load',
      message: error.message 
    });
  }
}

/**
 * What-if simulation
 * POST /api/evaluation/what-if
 */
async function whatIfSimulation(req, res) {
  try {
    const { studentId, hypotheticalPasses, targetYear, targetSemester } = req.body;
    const db = req.app.locals.db;

    if (!studentId || !hypotheticalPasses || !Array.isArray(hypotheticalPasses)) {
      return res.status(400).json({ 
        error: 'Student ID and hypotheticalPasses array are required' 
      });
    }

    const studentInfo = await evaluationService.getStudentInfo(db, studentId);
    if (!studentInfo) {
      return res.status(404).json({ error: 'Student not found' });
    }

    const targetY = targetYear || studentInfo.year_level;
    const targetS = targetSemester || '1st';

    const simulation = await evaluationService.whatIfSimulation(
      db,
      studentId,
      hypotheticalPasses,
      targetY,
      targetS
    );

    res.json(simulation);

  } catch (error) {
    console.error('[EvaluationController] What-if simulation error:', error);
    res.status(500).json({ 
      error: 'Simulation failed',
      message: error.message 
    });
  }
}

/**
 * Generate AI recommendation
 * POST /api/evaluation/recommend
 */
async function generateRecommendation(req, res) {
  try {
    const { studentId, constraints } = req.body;
    const db = req.app.locals.db;

    if (!studentId) {
      return res.status(400).json({ error: 'Student ID is required' });
    }

    // Get evaluation data
    const evaluation = await evaluationService.runFullEvaluation(db, studentId);
    
    // Generate AI recommendation
    const recommendation = await aiService.generateLoadRecommendation(
      evaluation.student,
      evaluation.nextSemester.eligibleSubjects,
      constraints || {}
    );

    res.json({
      student: evaluation.student,
      recommendation,
      eligibleSubjects: evaluation.nextSemester.eligibleSubjects,
      riskLevel: evaluation.riskAssessment.level
    });

  } catch (error) {
    console.error('[EvaluationController] Generate recommendation error:', error);
    res.status(500).json({ 
      error: 'Failed to generate recommendation',
      message: error.message 
    });
  }
}

/**
 * Get evaluation audit logs
 * GET /api/evaluation/audit/:studentId
 */
async function getAuditLogs(req, res) {
  try {
    const { studentId } = req.params;
    const db = req.app.locals.db;

    const query = `
      SELECT 
        ea.id,
        ea.student_id as studentId,
        ea.evaluated_by as evaluatedBy,
        u.name as evaluatorName,
        ea.evaluation_data as evaluationData,
        ea.created_at as createdAt
      FROM evaluation_audit ea
      LEFT JOIN users u ON ea.evaluated_by = u.id
      WHERE ea.student_id = ?
      ORDER BY ea.created_at DESC
      LIMIT 50
    `;

    db.query(query, [studentId], (err, results) => {
      if (err) {
        console.error('[EvaluationController] Audit query error:', err);
        return res.status(500).json({ error: 'Failed to fetch audit logs' });
      }

      const logs = results.map(row => ({
        ...row,
        evaluationData: JSON.parse(row.evaluationData || '{}')
      }));

      res.json({ logs });
    });

  } catch (error) {
    console.error('[EvaluationController] Get audit logs error:', error);
    res.status(500).json({ 
      error: 'Failed to get audit logs',
      message: error.message 
    });
  }
}

/**
 * Generate enrollment recommendation (core engine)
 * POST /api/evaluation/enrollment-recommendation
 * 
 * Uses the rule-based enrollment engine for accurate recommendations.
 * Respects prerequisites, auto-progression, summer eligibility, and 4th year strict validation.
 */
async function getEnrollmentRecommendation(req, res) {
  try {
    const { studentId } = req.body;
    const db = req.app.locals.db;

    if (!studentId) {
      return res.status(400).json({ error: 'Student ID is required' });
    }

    const recommendation = await enrollmentEngine.generateEnrollmentRecommendation(db, studentId);

    // Log audit
    if (req.user) {
      await logAudit(db, {
        userId: req.user.id,
        action: 'ENROLLMENT_RECOMMENDATION',
        targetId: studentId,
        details: {
          targetYear: recommendation.progression.targetSemester.year,
          targetSemester: recommendation.progression.targetSemester.semester,
          eligibleCount: recommendation.summary.eligibleCount,
          blockedCount: recommendation.summary.blockedCount
        }
      }).catch(err => console.error('[Audit] Failed to log:', err));
    }

    res.json(recommendation);

  } catch (error) {
    console.error('[EvaluationController] Enrollment recommendation error:', error);
    res.status(500).json({
      error: 'Failed to generate enrollment recommendation',
      message: error.message
    });
  }
}

/**
 * Get comprehensive student profile for monitoring
 * GET /api/evaluation/profile/:studentId
 */
async function getStudentProfile(req, res) {
  try {
    const { studentId } = req.params;
    const db = req.app.locals.db;

    const profile = await enhancedEvaluationService.getComprehensiveStudentProfile(db, studentId);
    res.json(profile);

  } catch (error) {
    console.error('[EvaluationController] Get profile error:', error);
    res.status(500).json({ 
      error: 'Failed to get student profile',
      message: error.message 
    });
  }
}

module.exports = {
  runEvaluation,
  getStudentEvaluation,
  getNextSemesterLoad,
  whatIfSimulation,
  generateRecommendation,
  getAuditLogs,
  getStudentProfile,
  getEnrollmentRecommendation
};
