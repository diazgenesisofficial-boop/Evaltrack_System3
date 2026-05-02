/**
 * AI Service
 * Handles GROQ AI integration for academic insights
 */

const axios = require('axios');

// GROQ API Keys - Read from environment variable (comma-separated)
const GROQ_API_KEYS = (process.env.GROQ_API_KEYS || '').split(',').map(k => k.trim()).filter(Boolean);

let groqLastIndex = 0;

/**
 * Make request to GROQ API with key rotation
 * @param {Array} messages - Chat messages
 * @param {Object} options - Request options
 * @returns {Promise<Object>} - AI response
 */
async function requestGroq(messages, options = {}) {
  const model = options.model || 'llama3-8b-8192';
  const timeout = options.timeout || 25000;
  const maxRetries = options.maxRetriesPerKey || 2;

  for (let i = 0; i < GROQ_API_KEYS.length; i++) {
    const keyIdx = (groqLastIndex + i) % GROQ_API_KEYS.length;
    const apiKey = GROQ_API_KEYS[keyIdx];

    for (let retry = 0; retry < maxRetries; retry++) {
      try {
        const resp = await axios.post(
          'https://api.groq.com/openai/v1/chat/completions',
          {
            model,
            messages,
            temperature: 0.7,
            max_tokens: 2048
          },
          {
            headers: {
              'Authorization': `Bearer ${apiKey}`,
              'Content-Type': 'application/json'
            },
            timeout
          }
        );

        groqLastIndex = keyIdx;
        const content = resp?.data?.choices?.[0]?.message?.content || '';
        return { success: true, content, keyUsed: keyIdx };

      } catch (err) {
        const status = err?.response?.status;
        const errorMsg = err?.response?.data?.error?.message || err.message;
        console.error(`[GROQ] Key ${keyIdx} failed (retry ${retry}): ${status || 'network'} - ${errorMsg}`);

        if (status === 429 || !status) {
          await new Promise(r => setTimeout(r, 1000 * (retry + 1)));
          continue;
        }
        break;
      }
    }
  }

  return { success: false, message: 'All API keys exhausted' };
}

/**
 * Generate AI insights for student evaluation
 * @param {Object} evaluationData - Student evaluation data
 * @returns {Promise<Object>} - AI insights
 */
async function generateEvaluationInsights(evaluationData) {
  const prompt = buildEvaluationPrompt(evaluationData);
  
  const messages = [
    {
      role: 'system',
      content: 'You are an academic program head assistant for BSIT at Jose Maria College. Provide professional, concise academic advice in valid JSON format only.'
    },
    {
      role: 'user',
      content: prompt
    }
  ];

  try {
    const response = await requestGroq(messages, {
      model: 'llama3-8b-8192',
      timeout: 30000
    });

    if (!response.success) {
      return getDefaultInsights(evaluationData);
    }

    // Parse JSON response
    const insights = parseAIResponse(response.content);
    return insights;

  } catch (error) {
    console.error('[AI Service] Error generating insights:', error);
    return getDefaultInsights(evaluationData);
  }
}

/**
 * Build evaluation prompt for AI
 * @param {Object} data - Evaluation data
 * @returns {string} - Formatted prompt
 */
function buildEvaluationPrompt(data) {
  const { studentSummary, gradesTable, eligibleSubjects, blockedSubjects, retakePriority } = data.aiContext;

  const gradesFormatted = gradesTable.map(g => 
    `- ${g.course}: ${g.grade} (${g.status})`
  ).join('\n');

  const eligibleFormatted = eligibleSubjects.map(s => 
    `- ${s.code}: ${s.title} (${s.units} units)`
  ).join('\n');

  const blockedFormatted = blockedSubjects.map(s => 
    `- ${s.code}: ${s.title} - ${s.reason}`
  ).join('\n');

  const retakeFormatted = retakePriority.map(r => 
    `- ${r.course}: ${r.priority} priority (blocking ${r.blocking} courses)`
  ).join('\n');

  return `You are an academic program head assistant for BSIT at Jose Maria College.

ACADEMIC RULES:
- Passing grade: 75 and above
- Failing grade: 74 and below
- Prerequisite rule: Cannot take course if any prerequisite is failed
- No-prerequisite courses: Can be taken regardless of other failures

STUDENT DATA:
- Name: ${studentSummary.name}
- Year Level: ${studentSummary.yearLevel}
- Academic Standing: ${studentSummary.standing}
- Average Grade: ${studentSummary.average}
- Failed Subjects Count: ${studentSummary.failedCount}

COMPLETED SUBJECTS:
${gradesFormatted || 'No completed subjects recorded'}

ELIGIBLE FOR NEXT SEMESTER:
${eligibleFormatted || 'No eligible subjects'}

BLOCKED SUBJECTS:
${blockedFormatted || 'No blocked subjects'}

RETAKE PRIORITY:
${retakeFormatted || 'No retakes needed'}

INSTRUCTIONS:
1. Analyze academic standing (Regular, Irregular, At Risk)
2. Recommend subject load (Full, Reduced, Focused)
3. Explain WHY subjects are blocked
4. Suggest intervention for failed subjects
5. Provide actionable advice for improvement

Output valid JSON only:
{
  "standing": "",
  "recommendedLoad": "",
  "explanation": "",
  "riskLevel": "Low|Medium|High|Critical",
  "advice": "",
  "interventionPlan": ""
}`;
}

/**
 * Parse AI response to extract JSON
 * @param {string} content - Raw AI response
 * @returns {Object} - Parsed insights
 */
function parseAIResponse(content) {
  try {
    // Try to find JSON in the response
    const jsonMatch = content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    
    // If no JSON found, return default
    return getDefaultInsights();
  } catch (error) {
    console.error('[AI Service] Error parsing AI response:', error);
    return getDefaultInsights();
  }
}

/**
 * Get default insights when AI fails
 * @param {Object} evaluationData - Evaluation data
 * @returns {Object} - Default insights
 */
function getDefaultInsights(evaluationData) {
  if (!evaluationData) {
    return {
      standing: 'Unknown',
      recommendedLoad: 'Reduced',
      explanation: 'Unable to generate AI insights at this time.',
      riskLevel: 'Medium',
      advice: 'Please consult with your program head for academic guidance.',
      interventionPlan: 'Schedule an appointment with academic advising.'
    };
  }

  const { studentSummary, blockedSubjects } = evaluationData.aiContext;
  const riskLevel = studentSummary.failedCount >= 3 ? 'High' : 
                    studentSummary.failedCount >= 1 ? 'Medium' : 'Low';
  
  return {
    standing: studentSummary.standing,
    recommendedLoad: studentSummary.failedCount >= 2 ? 'Focused' : 
                     studentSummary.failedCount >= 1 ? 'Reduced' : 'Full',
    explanation: blockedSubjects.length > 0 
      ? `Blocked from ${blockedSubjects.length} subjects due to unmet prerequisites.`
      : 'All prerequisites satisfied.',
    riskLevel,
    advice: studentSummary.failedCount > 0 
      ? 'Focus on retaking failed subjects before taking new courses.'
      : 'Maintain current academic performance.',
    interventionPlan: studentSummary.failedCount >= 2 
      ? 'Required academic advising session recommended.'
      : 'Continue monitoring academic progress.'
  };
}

/**
 * Generate subject load recommendation with AI
 * @param {Object} studentData - Student data
 * @param {Array} eligibleSubjects - Eligible subjects
 * @param {Object} constraints - Load constraints
 * @returns {Promise<Object>} - AI recommendation
 */
async function generateLoadRecommendation(studentData, eligibleSubjects, constraints = {}) {
  const prompt = `Recommend subject load for:
Student: ${studentData.name}
Year Level: ${studentData.yearLevel}
Standing: ${studentData.standing}
Failed Count: ${studentData.failedCount || 0}

Eligible Subjects (${eligibleSubjects.length}):
${eligibleSubjects.map(s => `- ${s.code}: ${s.title} (${s.units} units)`).join('\n')}

Constraints:
- Max Units: ${constraints.maxUnits || 24}
- Must include retakes: ${constraints.requireRetakes ? 'Yes' : 'No'}

Recommend which subjects to take. Output JSON:
{
  "recommendedSubjects": ["course codes"],
  "totalUnits": number,
  "rationale": "explanation"
}`;

  const messages = [
    {
      role: 'system',
      content: 'You are an academic advisor. Recommend appropriate subject load based on student standing and history.'
    },
    {
      role: 'user',
      content: prompt
    }
  ];

  try {
    const response = await requestGroq(messages, { timeout: 20000 });
    if (response.success) {
      const jsonMatch = response.content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    }
  } catch (error) {
    console.error('[AI Service] Error generating load recommendation:', error);
  }

  // Default recommendation
  return {
    recommendedSubjects: eligibleSubjects.slice(0, 5).map(s => s.code),
    totalUnits: eligibleSubjects.slice(0, 5).reduce((sum, s) => sum + s.units, 0),
    rationale: 'Default recommendation based on standard load.'
  };
}

module.exports = {
  requestGroq,
  generateEvaluationInsights,
  generateLoadRecommendation,
  parseAIResponse
};
