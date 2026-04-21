const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { generateRecommendationDetails } = require('../services/geminiService');

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function normalizeAnswerRows(rows) {
  const grouped = new Map();

  for (const row of rows) {
    if (!grouped.has(row.question_id)) {
      grouped.set(row.question_id, {
        questionId: row.question_id,
        questionText: row.question_text,
        category: row.category,
        selectedOptions: []
      });
    }

    grouped.get(row.question_id).selectedOptions.push({
      optionId: row.option_id,
      optionText: row.option_text,
      score: row.score,
      targetMajor: row.target_major
    });
  }

  return Array.from(grouped.values());
}

function parseJsonSafely(value, fallback = []) {
  try {
    return JSON.parse(value || JSON.stringify(fallback));
  } catch (error) {
    return fallback;
  }
}

function normalizeText(value = '') {
  return String(value).toLowerCase().trim();
}

function incrementSignal(signals, key, amount = 1) {
  signals[key] = (signals[key] || 0) + amount;
}

function extractUserSignalsFromAnswers(answerDetails = [], topMajors = []) {
  const signals = {
    analytical: 0,
    people_oriented: 0,
    creativity: 0,
    technical: 0,
    leadership: 0,
    business: 0,
    research: 0,
    health: 0,
    communication: 0,
    structure: 0,
    ambiguity_tolerance: 0,
    hands_on: 0
  };

  const majorSignals = {};

  for (const item of answerDetails) {
    const questionText = normalizeText(item.questionText);
    const category = normalizeText(item.category);

    for (const option of item.selectedOptions || []) {
      const optionText = normalizeText(option.optionText);
      const major = option.targetMajor;
      const scoreWeight = Math.max(Number(option.score || 0), 1);

      majorSignals[major] = (majorSignals[major] || 0) + scoreWeight;

      const combined = `${questionText} ${optionText} ${normalizeText(major)}`;

      if (
        combined.includes('data') ||
        combined.includes('logic') ||
        combined.includes('pattern') ||
        combined.includes('analysis') ||
        combined.includes('analytical') ||
        combined.includes('complex problem')
      ) {
        incrementSignal(signals, 'analytical', scoreWeight);
      }

      if (
        combined.includes('people') ||
        combined.includes('community') ||
        combined.includes('empathy') ||
        combined.includes('support') ||
        combined.includes('helping') ||
        combined.includes('human impact') ||
        combined.includes('well being')
      ) {
        incrementSignal(signals, 'people_oriented', scoreWeight);
      }

      if (
        combined.includes('design') ||
        combined.includes('creative') ||
        combined.includes('visual') ||
        combined.includes('art') ||
        combined.includes('music') ||
        combined.includes('interface') ||
        combined.includes('user experience')
      ) {
        incrementSignal(signals, 'creativity', scoreWeight);
      }

      if (
        combined.includes('software') ||
        combined.includes('system') ||
        combined.includes('technical') ||
        combined.includes('programming') ||
        combined.includes('developer') ||
        combined.includes('engineering')
      ) {
        incrementSignal(signals, 'technical', scoreWeight);
      }

      if (
        combined.includes('lead') ||
        combined.includes('leadership') ||
        combined.includes('manage') ||
        combined.includes('team') ||
        combined.includes('strategic decisions') ||
        combined.includes('organization')
      ) {
        incrementSignal(signals, 'leadership', scoreWeight);
      }

      if (
        combined.includes('business') ||
        combined.includes('market') ||
        combined.includes('startup') ||
        combined.includes('finance') ||
        combined.includes('financial') ||
        combined.includes('growth')
      ) {
        incrementSignal(signals, 'business', scoreWeight);
      }

      if (
        combined.includes('research') ||
        combined.includes('scientific') ||
        combined.includes('discovery') ||
        combined.includes('evidence') ||
        combined.includes('study') ||
        combined.includes('knowledge')
      ) {
        incrementSignal(signals, 'research', scoreWeight);
      }

      if (
        combined.includes('health') ||
        combined.includes('medical') ||
        combined.includes('medicine') ||
        combined.includes('human body') ||
        combined.includes('patient') ||
        combined.includes('hospital') ||
        combined.includes('biology')
      ) {
        incrementSignal(signals, 'health', scoreWeight);
      }

      if (
        combined.includes('communicat') ||
        combined.includes('audience') ||
        combined.includes('present') ||
        combined.includes('explain') ||
        combined.includes('persuasive')
      ) {
        incrementSignal(signals, 'communication', scoreWeight);
      }

      if (
        combined.includes('structured') ||
        combined.includes('plan') ||
        combined.includes('process') ||
        combined.includes('organized') ||
        combined.includes('clear path')
      ) {
        incrementSignal(signals, 'structure', scoreWeight);
      }

      if (
        combined.includes('ambiguity') ||
        combined.includes('open ended') ||
        combined.includes('without a clear') ||
        combined.includes('uncertain') ||
        combined.includes('adapt quickly')
      ) {
        incrementSignal(signals, 'ambiguity_tolerance', scoreWeight);
      }

      if (
        combined.includes('hands on') ||
        combined.includes('build') ||
        combined.includes('create') ||
        combined.includes('prototype') ||
        combined.includes('tangible') ||
        combined.includes('practical')
      ) {
        incrementSignal(signals, 'hands_on', scoreWeight);
      }

      if (category === 'skills' && combined.includes('explain')) {
        incrementSignal(signals, 'communication', 1);
      }

      if (category === 'work style' && combined.includes('independent')) {
        incrementSignal(signals, 'structure', 1);
      }
    }
  }

  const sortedSignals = Object.entries(signals)
    .map(([signal, value]) => ({ signal, value }))
    .sort((a, b) => b.value - a.value);

  const strongestSignals = sortedSignals.filter((item) => item.value > 0).slice(0, 6);
  const strongestMajors = topMajors.slice(0, 3).map((item) => item.major);

  return {
    strongestMajors,
    strongestSignals,
    signalScores: signals,
    majorScores: majorSignals
  };
}

async function validateSessionOwnership(sessionId, userId) {
  if (!sessionId) return null;

  const session = await get(
    `
      SELECT id, user_id, status
      FROM assessment_sessions
      WHERE id = ?
      LIMIT 1
    `,
    [Number(sessionId)]
  );

  if (!session) {
    throw new Error('SESSION_NOT_FOUND');
  }

  if (Number(session.user_id) !== Number(userId)) {
    throw new Error('SESSION_USER_MISMATCH');
  }

  return session;
}

async function completeSession(sessionId, topMajors, answerSignals) {
  if (!sessionId) return;

  await run(
    `
      UPDATE assessment_sessions
      SET
        status = 'completed',
        completed_at = CURRENT_TIMESTAMP,
        strongest_major_signals = ?
      WHERE id = ?
    `,
    [
      JSON.stringify({
        topMajors: topMajors.slice(0, 3),
        answerSignals
      }),
      Number(sessionId)
    ]
  );
}

async function getSessionAnswerRows(sessionId) {
  return all(
    `
      SELECT
        sq.id AS question_id,
        sq.question_text_snapshot AS question_text,
        sq.category,
        sqo.id AS option_id,
        sqo.option_text,
        sqo.score,
        sqo.target_major
      FROM session_answers sa
      INNER JOIN session_questions sq ON sq.id = sa.session_question_id
      INNER JOIN session_question_options sqo ON sqo.id = sa.session_option_id
      WHERE sa.session_id = ?
      ORDER BY sq.question_order ASC, sqo.option_order ASC, sqo.id ASC
    `,
    [Number(sessionId)]
  );
}

async function buildRawAnswersFromSession(sessionId) {
  const rows = await all(
    `
      SELECT
        sa.session_question_id,
        sa.session_option_id,
        sa.question_order
      FROM session_answers sa
      WHERE sa.session_id = ?
      ORDER BY sa.question_order ASC, sa.id ASC
    `,
    [Number(sessionId)]
  );

  return rows.map((row) => ({
    questionId: row.session_question_id,
    optionId: row.session_option_id,
    source: 'session'
  }));
}

async function getRowsFromExplicitAnswers(sessionId, answers) {
  const optionIds = answers.flatMap((answer) => {
    if (Array.isArray(answer.optionIds)) {
      return answer.optionIds
        .map((id) => Number(id))
        .filter((id) => !Number.isNaN(id));
    }

    if (
      answer.optionId !== undefined &&
      answer.optionId !== null &&
      !Number.isNaN(Number(answer.optionId))
    ) {
      return [Number(answer.optionId)];
    }

    return [];
  });

  if (!optionIds.length) {
    throw new Error('INVALID_ANSWERS_PAYLOAD');
  }

  if (sessionId) {
    const placeholders = optionIds.map(() => '?').join(',');

    return all(
      `
        SELECT
          sq.id AS question_id,
          sq.question_text_snapshot AS question_text,
          sq.category,
          sqo.id AS option_id,
          sqo.option_text,
          sqo.score,
          sqo.target_major
        FROM session_question_options sqo
        INNER JOIN session_questions sq ON sq.id = sqo.session_question_id
        WHERE sq.session_id = ?
          AND sqo.id IN (${placeholders})
        ORDER BY sq.question_order ASC, sqo.option_order ASC, sqo.id ASC
      `,
      [Number(sessionId), ...optionIds]
    );
  }

  const placeholders = optionIds.map(() => '?').join(',');

  return all(
    `
      SELECT
        q.id AS question_id,
        q.question_text,
        q.category,
        qo.id AS option_id,
        qo.option_text,
        qo.score,
        qo.target_major
      FROM question_options qo
      INNER JOIN questions q ON q.id = qo.question_id
      WHERE qo.id IN (${placeholders})
      ORDER BY q.question_order ASC, qo.option_order ASC, qo.id ASC
    `,
    optionIds
  );
}

async function buildResultPayload({ userId, sessionId = null, answers = null }) {
  let rows = [];
  let rawAnswers = Array.isArray(answers) ? answers : [];

  if (sessionId && (!Array.isArray(answers) || answers.length === 0)) {
    rows = await getSessionAnswerRows(Number(sessionId));
    rawAnswers = await buildRawAnswersFromSession(Number(sessionId));

    if (!rows.length) {
      throw new Error('SESSION_HAS_NO_ANSWERS');
    }
  } else {
    rows = await getRowsFromExplicitAnswers(sessionId, answers);

    if (!rows.length) {
      throw new Error('INVALID_ANSWER_IDS');
    }

    const selectedCount = Array.isArray(answers)
      ? answers.flatMap((answer) => {
          if (Array.isArray(answer.optionIds)) return answer.optionIds;
          if (answer.optionId !== undefined && answer.optionId !== null) return [answer.optionId];
          return [];
        }).length
      : 0;

    if (!rows || rows.length !== selectedCount) {
      throw new Error('INVALID_ANSWER_IDS');
    }
  }

  const answerDetails = normalizeAnswerRows(rows);
  const scoreMap = {};

  rows.forEach((row) => {
    scoreMap[row.target_major] = (scoreMap[row.target_major] || 0) + Number(row.score || 0);
  });

  const allRankedMajors = Object.entries(scoreMap)
    .map(([major, score]) => ({ major, score }))
    .sort((a, b) => b.score - a.score);

  const topMajors = allRankedMajors.slice(0, 5);
  const topThreeMajors = allRankedMajors.slice(0, 3);

  const answerSignals = extractUserSignalsFromAnswers(answerDetails, topMajors);

  const recommendedMajor = topMajors[0]?.major || 'Computer Science';
  const recommendation = await generateRecommendationDetails(
    recommendedMajor,
    topMajors,
    answerDetails
  );

  const enrichedAnswers = {
    rawAnswers,
    answerDetails,
    answerSignals
  };

  const insertResult = await run(
    `
      INSERT INTO results (
        user_id,
        answers,
        recommended_major,
        explanation,
        major_description,
        study_plan,
        subject_explanations,
        career_paths,
        top_majors
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      Number(userId),
      JSON.stringify(enrichedAnswers),
      recommendation.recommendedMajor,
      recommendation.explanation,
      recommendation.majorDescription,
      JSON.stringify(recommendation.studyPlan),
      JSON.stringify(recommendation.subjectDescriptions),
      JSON.stringify(recommendation.careerPaths),
      JSON.stringify(topMajors)
    ]
  );

  if (sessionId) {
    await completeSession(Number(sessionId), topMajors, answerSignals);
  }

  return {
    resultId: insertResult.lastID,
    sessionId: sessionId ? Number(sessionId) : null,
    recommendedMajor: recommendation.recommendedMajor,
    explanation: recommendation.explanation,
    majorDescription: recommendation.majorDescription,
    studyPlan: recommendation.studyPlan,
    subjectDescriptions: recommendation.subjectDescriptions,
    careerOpportunities: recommendation.careerPaths,
    topMajors,
    topThreeMajors,
    answerSignals,
    answers: rawAnswers
  };
}

function handleSessionValidationError(res, sessionError) {
  if (sessionError.message === 'SESSION_NOT_FOUND') {
    return res.status(404).json({
      success: false,
      message: 'Session not found'
    });
  }

  if (sessionError.message === 'SESSION_USER_MISMATCH') {
    return res.status(403).json({
      success: false,
      message: 'This session does not belong to the provided userId'
    });
  }

  return null;
}

router.post('/submit-answers', async (req, res) => {
  try {
    const { userId, sessionId, answers } = req.body;

    if (!userId || Number.isNaN(Number(userId))) {
      return res.status(400).json({
        success: false,
        message: 'userId must be a valid number'
      });
    }

    if (sessionId !== undefined && sessionId !== null && Number.isNaN(Number(sessionId))) {
      return res.status(400).json({
        success: false,
        message: 'sessionId must be a valid number'
      });
    }

    if (Array.isArray(answers) && answers.length > 20) {
      return res.status(400).json({
        success: false,
        message: 'Too many answers provided'
      });
    }

    if ((!Array.isArray(answers) || answers.length === 0) && !sessionId) {
      return res.status(400).json({
        success: false,
        message: 'Provide answers, or provide a valid sessionId with saved session_answers'
      });
    }

    try {
      if (sessionId) {
        await validateSessionOwnership(Number(sessionId), Number(userId));
      }
    } catch (sessionError) {
      const handled = handleSessionValidationError(res, sessionError);
      if (handled) return handled;
      throw sessionError;
    }

    let resultPayload;

    try {
      resultPayload = await buildResultPayload({
        userId: Number(userId),
        sessionId: sessionId ? Number(sessionId) : null,
        answers: Array.isArray(answers) ? answers : null
      });
    } catch (buildError) {
      if (buildError.message === 'INVALID_ANSWERS_PAYLOAD') {
        return res.status(400).json({
          success: false,
          message: 'Each answer must include a valid optionId or optionIds array'
        });
      }

      if (buildError.message === 'INVALID_ANSWER_IDS') {
        return res.status(400).json({
          success: false,
          message: 'Some selected option IDs are invalid'
        });
      }

      if (buildError.message === 'SESSION_HAS_NO_ANSWERS') {
        return res.status(400).json({
          success: false,
          message: 'This session does not contain any saved answers yet'
        });
      }

      throw buildError;
    }

    return res.json({
      success: true,
      message: 'Recommendations generated and saved successfully',
      data: resultPayload
    });
  } catch (error) {
    console.error('Error in submit-answers:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

router.post('/complete-session', async (req, res) => {
  try {
    const { userId, sessionId } = req.body;

    if (!userId || Number.isNaN(Number(userId))) {
      return res.status(400).json({
        success: false,
        message: 'userId must be a valid number'
      });
    }

    if (!sessionId || Number.isNaN(Number(sessionId))) {
      return res.status(400).json({
        success: false,
        message: 'sessionId must be a valid number'
      });
    }

    try {
      await validateSessionOwnership(Number(sessionId), Number(userId));
    } catch (sessionError) {
      const handled = handleSessionValidationError(res, sessionError);
      if (handled) return handled;
      throw sessionError;
    }

    let resultPayload;

    try {
      resultPayload = await buildResultPayload({
        userId: Number(userId),
        sessionId: Number(sessionId),
        answers: null
      });
    } catch (buildError) {
      if (buildError.message === 'SESSION_HAS_NO_ANSWERS') {
        return res.status(400).json({
          success: false,
          message: 'This session does not contain any saved answers yet'
        });
      }

      throw buildError;
    }

    return res.json({
      success: true,
      message: 'Adaptive session completed successfully',
      data: resultPayload
    });
  } catch (error) {
    console.error('Error in complete-session:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

router.get('/latest', (req, res) => {
  const { userId } = req.query;

  if (!userId || Number.isNaN(Number(userId))) {
    return res.status(400).json({
      success: false,
      message: 'userId must be a valid number'
    });
  }

  const sql = `
    SELECT
      id,
      user_id,
      recommended_major,
      explanation,
      major_description,
      study_plan,
      subject_explanations,
      career_paths,
      top_majors,
      answers,
      created_at
    FROM results
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  `;

  db.get(sql, [Number(userId)], (err, row) => {
    if (err) {
      console.error('Failed to fetch latest result:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch latest result'
      });
    }

    if (!row) {
      return res.status(404).json({
        success: false,
        message: 'No results found for this user'
      });
    }

    const parsedTopMajors = parseJsonSafely(row.top_majors, []);
    const parsedAnswers = parseJsonSafely(row.answers, {});

    return res.json({
      success: true,
      message: 'Latest result fetched successfully',
      data: {
        resultId: row.id,
        userId: row.user_id,
        recommendedMajor: row.recommended_major,
        explanation: row.explanation,
        majorDescription: row.major_description,
        studyPlan: parseJsonSafely(row.study_plan, []),
        subjectDescriptions: parseJsonSafely(row.subject_explanations, []),
        careerOpportunities: parseJsonSafely(row.career_paths, []),
        topMajors: parsedTopMajors,
        topThreeMajors: parsedTopMajors.slice(0, 3),
        answers: parsedAnswers.rawAnswers || [],
        answerDetails: parsedAnswers.answerDetails || [],
        answerSignals: parsedAnswers.answerSignals || {},
        createdAt: row.created_at
      }
    });
  });
});

router.get('/history', (req, res) => {
  const { userId } = req.query;

  if (!userId || Number.isNaN(Number(userId))) {
    return res.status(400).json({
      success: false,
      message: 'userId must be a valid number'
    });
  }

  const sql = `
    SELECT
      id,
      user_id,
      recommended_major,
      explanation,
      major_description,
      study_plan,
      subject_explanations,
      career_paths,
      top_majors,
      answers,
      created_at
    FROM results
    WHERE user_id = ?
    ORDER BY created_at DESC, id DESC
  `;

  db.all(sql, [Number(userId)], (err, rows) => {
    if (err) {
      console.error('Failed to fetch user history:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch user history'
      });
    }

    const history = rows.map((row, index) => {
      const parsedTopMajors = parseJsonSafely(row.top_majors, []);
      const parsedAnswers = parseJsonSafely(row.answers, {});

      return {
        resultId: row.id,
        userId: row.user_id,
        attemptNumber: rows.length - index,
        recommendedMajor: row.recommended_major,
        explanation: row.explanation,
        majorDescription: row.major_description,
        studyPlan: parseJsonSafely(row.study_plan, []),
        subjectDescriptions: parseJsonSafely(row.subject_explanations, []),
        careerOpportunities: parseJsonSafely(row.career_paths, []),
        topMajors: parsedTopMajors,
        topThreeMajors: parsedTopMajors.slice(0, 3),
        answers: parsedAnswers.rawAnswers || [],
        answerDetails: parsedAnswers.answerDetails || [],
        answerSignals: parsedAnswers.answerSignals || {},
        createdAt: row.created_at
      };
    });

    return res.json({
      success: true,
      message: 'User history fetched successfully',
      count: history.length,
      data: history
    });
  });
});

router.get('/:resultId', (req, res) => {
  const { resultId } = req.params;

  if (!resultId || Number.isNaN(Number(resultId))) {
    return res.status(400).json({
      success: false,
      message: 'resultId must be a valid number'
    });
  }

  const sql = `
    SELECT
      id,
      user_id,
      recommended_major,
      explanation,
      major_description,
      study_plan,
      subject_explanations,
      career_paths,
      top_majors,
      answers,
      created_at
    FROM results
    WHERE id = ?
    LIMIT 1
  `;

  db.get(sql, [Number(resultId)], (err, row) => {
    if (err) {
      console.error('Failed to fetch result details:', err);
      return res.status(500).json({
        success: false,
        message: 'Failed to fetch result details'
      });
    }

    if (!row) {
      return res.status(404).json({
        success: false,
        message: 'Result not found'
      });
    }

    const parsedTopMajors = parseJsonSafely(row.top_majors, []);
    const parsedAnswers = parseJsonSafely(row.answers, {});

    return res.json({
      success: true,
      message: 'Result details fetched successfully',
      data: {
        resultId: row.id,
        userId: row.user_id,
        recommendedMajor: row.recommended_major,
        explanation: row.explanation,
        majorDescription: row.major_description,
        studyPlan: parseJsonSafely(row.study_plan, []),
        subjectDescriptions: parseJsonSafely(row.subject_explanations, []),
        careerOpportunities: parseJsonSafely(row.career_paths, []),
        topMajors: parsedTopMajors,
        topThreeMajors: parsedTopMajors.slice(0, 3),
        answers: parsedAnswers.rawAnswers || [],
        answerDetails: parsedAnswers.answerDetails || [],
        answerSignals: parsedAnswers.answerSignals || {},
        createdAt: row.created_at
      }
    });
  });
});

module.exports = router;