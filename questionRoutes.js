const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { generateDynamicQuestions, FALLBACK_QUESTIONS } = require('../services/geminiService');

const TARGET_PER_CATEGORY = 5;
const TOTAL_TARGET = 20;
const CATEGORIES = ['Interests', 'Skills', 'Work Style', 'Future Goals'];

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row);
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

function normalizeCategory(category = '') {
  const value = String(category).trim().toLowerCase();

  if (value === 'interests') return 'Interests';
  if (value === 'skills') return 'Skills';
  if (value === 'work style' || value === 'workstyle') return 'Work Style';
  if (value === 'future goals' || value === 'futuregoals') return 'Future Goals';

  return 'Interests';
}

function buildSimilarityKey(questionText = '') {
  return String(questionText)
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function shuffleArray(items) {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function groupOptionsByQuestionId(options) {
  return options.reduce((acc, option) => {
    if (!acc[option.question_id]) acc[option.question_id] = [];
    acc[option.question_id].push({
      id: option.id,
      optionText: option.option_text,
      score: option.score,
      targetMajor: option.target_major,
      optionOrder: option.option_order
    });
    return acc;
  }, {});
}

function detectIntentTag(questionText = '') {
  const text = buildSimilarityKey(questionText);

  if (text.startsWith('which ') || text.startsWith('what ') || text.startsWith('how ')) {
    return 'preference';
  }

  if (text.startsWith('i ') || text.startsWith('my ')) {
    return 'self-reflection';
  }

  if (text.includes('career') || text.includes('future') || text.includes('long term')) {
    return 'goal';
  }

  if (text.includes('project') || text.includes('environment') || text.includes('workplace')) {
    return 'scenario';
  }

  return 'general';
}

function extractThemeTags(questionText = '', options = []) {
  const text = `${questionText} ${(options || []).map((option) => option.optionText || '').join(' ')}`.toLowerCase();

  const themeMap = {
    technology: ['technology', 'software', 'coding', 'programming', 'developer', 'digital', 'ai', 'machine learning', 'systems', 'technical', 'app'],
    health: ['health', 'medical', 'medicine', 'patient', 'hospital', 'clinic', 'human body', 'biology', 'care'],
    business: ['business', 'management', 'market', 'finance', 'economics', 'strategy', 'leadership', 'startup', 'company'],
    creativity: ['design', 'creative', 'art', 'visual', 'music', 'interface', 'ux', 'ui', 'product design'],
    people: ['people', 'community', 'social', 'helping', 'empathy', 'behavior', 'psychology', 'communication', 'education'],
    research: ['research', 'analysis', 'data', 'scientific', 'evidence', 'patterns', 'reports', 'statistics'],
    teamwork: ['team', 'collaborative', 'group', 'stakeholder', 'leadership', 'shared'],
    independent_work: ['independent', 'autonomy', 'deep focus', 'solitary', 'self directed'],
    hands_on: ['build', 'prototype', 'practical', 'fixing', 'tangible', 'device'],
    problem_solving: ['problem', 'solution', 'debugging', 'logic', 'reasoning', 'complex systems'],
    structure: ['structured', 'guidelines', 'clear path', 'organized', 'measurable', 'process', 'planning'],
    ambiguity: ['ambiguity', 'open ended', 'uncertain', 'without a clear', 'adapt', 'explore'],
    entrepreneurship: ['venture', 'startup', 'opportunity', 'innovation', 'business idea']
  };

  const tags = [];

  for (const [tag, keywords] of Object.entries(themeMap)) {
    if (keywords.some((keyword) => text.includes(keyword))) {
      tags.push(tag);
    }
  }

  return tags.length ? tags : ['general'];
}

function buildQuestionProfile(question) {
  const questionText = String(question.questionText || '').trim();
  const options = Array.isArray(question.options) ? question.options : [];

  return {
    ...question,
    category: normalizeCategory(question.category),
    similarityKey: buildSimilarityKey(questionText),
    intentTag: detectIntentTag(questionText),
    themeTags: extractThemeTags(questionText, options)
  };
}

function countOverlap(listA = [], listB = []) {
  const setB = new Set(listB);
  return listA.filter((item) => setB.has(item)).length;
}

function validateQuestion(question) {
  if (!question) return false;
  if (!question.questionText || !String(question.questionText).trim()) return false;
  if (!Array.isArray(question.options)) return false;

  const requiredCount = question.questionType === 'likert' ? 5 : 4;
  if (question.options.length !== requiredCount) return false;

  return question.options.every(
    (option) =>
      option &&
      String(option.optionText || '').trim() &&
      option.targetMajor &&
      !Number.isNaN(Number(option.score))
  );
}

async function getQuestionsPayload(res) {
  const questions = await all(
    `
      SELECT id, question_text, category, question_type, question_order
      FROM questions
      ORDER BY question_order ASC, id ASC
    `
  );

  const options = await all(
    `
      SELECT id, question_id, option_text, score, target_major, option_order
      FROM question_options
      ORDER BY question_id ASC, option_order ASC, id ASC
    `
  );

  const optionsByQuestionId = groupOptionsByQuestionId(options);

  const formattedQuestions = questions.map((question) => ({
    id: question.id,
    questionText: question.question_text,
    category: question.category,
    questionType: question.question_type || 'multiple-choice',
    questionOrder: question.question_order,
    options: optionsByQuestionId[question.id] || []
  }));

  return res.json({
    success: true,
    count: formattedQuestions.length,
    data: formattedQuestions
  });
}

async function createAssessmentSession(userId, strongestMajorSignals = []) {
  const result = await run(
    `
      INSERT INTO assessment_sessions (user_id, status, strongest_major_signals)
      VALUES (?, 'active', ?)
    `,
    [Number(userId), JSON.stringify(strongestMajorSignals)]
  );

  return result.lastID;
}

async function getUserQuestionHistory(userId) {
  const rows = await all(
    `
      SELECT
        sq.question_id,
        sq.question_text_snapshot,
        sq.category,
        sq.similarity_key,
        sq.created_at
      FROM session_questions sq
      INNER JOIN assessment_sessions s ON s.id = sq.session_id
      WHERE s.user_id = ?
      ORDER BY sq.created_at DESC, sq.id DESC
    `,
    [Number(userId)]
  );

  const exactQuestionIds = new Set();
  const similarityKeys = new Set();
  const intentCounts = {};
  const themeCounts = {};

  rows.forEach((row) => {
    if (row.question_id) exactQuestionIds.add(Number(row.question_id));
    if (row.similarity_key) similarityKeys.add(row.similarity_key);

    const profile = buildQuestionProfile({
      questionText: row.question_text_snapshot,
      category: row.category,
      options: []
    });

    intentCounts[profile.intentTag] = (intentCounts[profile.intentTag] || 0) + 1;

    profile.themeTags.forEach((tag) => {
      themeCounts[tag] = (themeCounts[tag] || 0) + 1;
    });
  });

  return {
    rows,
    exactQuestionIds,
    similarityKeys,
    intentCounts,
    themeCounts
  };
}

async function getLatestTopMajors(userId) {
  const latestResult = await get(
    `
      SELECT top_majors
      FROM results
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 1
    `,
    [Number(userId)]
  );

  if (!latestResult?.top_majors) return [];

  try {
    const parsed = JSON.parse(latestResult.top_majors);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

async function getLatestAnswerSignals(userId) {
  const latestResult = await get(
    `
      SELECT answers
      FROM results
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 1
    `,
    [Number(userId)]
  );

  if (!latestResult?.answers) {
    return {
      strongestSignals: [],
      signalScores: {},
      majorScores: {}
    };
  }

  try {
    const parsed = JSON.parse(latestResult.answers);
    return parsed?.answerSignals || {
      strongestSignals: [],
      signalScores: {},
      majorScores: {}
    };
  } catch (error) {
    return {
      strongestSignals: [],
      signalScores: {},
      majorScores: {}
    };
  }
}

function mapSignalToThemes(signalName = '') {
  const mapping = {
    analytical: ['problem_solving', 'research', 'technology'],
    people_oriented: ['people', 'teamwork', 'health'],
    creativity: ['creativity', 'hands_on'],
    technical: ['technology', 'problem_solving', 'hands_on'],
    leadership: ['business', 'teamwork', 'structure'],
    business: ['business', 'structure', 'entrepreneurship'],
    research: ['research', 'problem_solving'],
    health: ['health', 'people'],
    communication: ['people', 'teamwork'],
    structure: ['structure', 'business'],
    ambiguity_tolerance: ['ambiguity', 'research', 'entrepreneurship'],
    hands_on: ['hands_on', 'technology', 'creativity']
  };

  return mapping[signalName] || [];
}

function getStrongSignalThemes(answerSignals = {}) {
  const strongestSignals = Array.isArray(answerSignals?.strongestSignals)
    ? answerSignals.strongestSignals
    : [];

  const themes = strongestSignals.flatMap((item) => mapSignalToThemes(item.signal));
  return [...new Set(themes)];
}

function getWeakSignalThemes(answerSignals = {}) {
  const scores = answerSignals?.signalScores || {};
  const weakSignals = Object.entries(scores)
    .filter(([, value]) => Number(value || 0) === 0)
    .map(([signal]) => signal);

  return [...new Set(weakSignals.flatMap((signal) => mapSignalToThemes(signal)))];
}

function scoreQuestionCandidate(question, topMajors = [], history = {}, answerSignals = {}, selectedQuestions = []) {
  const strongMajors = topMajors.slice(0, 3).map((item) => item.major);
  const selectedThemeTags = selectedQuestions.flatMap((item) => item.themeTags || []);
  const selectedIntentTags = selectedQuestions.map((item) => item.intentTag);

  const strongSignalThemes = getStrongSignalThemes(answerSignals);
  const weakSignalThemes = getWeakSignalThemes(answerSignals);

  const signalMatches = (question.options || []).filter((option) =>
    strongMajors.includes(option.targetMajor)
  ).length;

  const historyThemePenalty = (question.themeTags || []).reduce(
    (sum, tag) => sum + (history.themeCounts?.[tag] || 0),
    0
  );

  const historyIntentPenalty = history.intentCounts?.[question.intentTag] || 0;
  const selectedThemePenalty = countOverlap(question.themeTags || [], selectedThemeTags);
  const selectedIntentPenalty = selectedIntentTags.includes(question.intentTag) ? 1 : 0;

  const strongSignalBonus = countOverlap(question.themeTags || [], strongSignalThemes);
  const weakSignalCoverageBonus = countOverlap(question.themeTags || [], weakSignalThemes);
  const uniqueMajorBonus = new Set((question.options || []).map((option) => option.targetMajor)).size;

  return (
    signalMatches * 5 +
    strongSignalBonus * 4 +
    weakSignalCoverageBonus * 2 +
    uniqueMajorBonus * 0.5 -
    historyThemePenalty * 2 -
    historyIntentPenalty * 1.5 -
    selectedThemePenalty * 3 -
    selectedIntentPenalty * 1
  );
}

function prioritizeQuestionsBySignals(questions, topMajors = [], history = {}, answerSignals = {}, selectedQuestions = []) {
  return [...questions].sort((a, b) => {
    const aScore = scoreQuestionCandidate(a, topMajors, history, answerSignals, selectedQuestions);
    const bScore = scoreQuestionCandidate(b, topMajors, history, answerSignals, selectedQuestions);
    return bScore - aScore;
  });
}

function buildDynamicCandidates(dynamicQuestions, history, mode = 'strict') {
  let candidates = dynamicQuestions
    .map((question, index) =>
      buildQuestionProfile({
        id: null,
        questionText: String(question.questionText || '').trim(),
        category: normalizeCategory(question.category),
        questionType: question.questionType || 'multiple-choice',
        questionOrder: index + 1,
        options: (question.options || []).map((option, optionIndex) => ({
          id: null,
          optionText: option.optionText,
          score: Number(option.score || 0),
          targetMajor: option.targetMajor,
          optionOrder: option.optionOrder || optionIndex + 1
        })),
        source: 'gemini'
      })
    )
    .filter((question) => validateQuestion(question))
    .filter((question) => !history.similarityKeys.has(question.similarityKey));

  if (mode === 'strict') {
    candidates = candidates.filter((question) => {
      const historyThemeOverlap = countOverlap(
        question.themeTags || [],
        Object.keys(history.themeCounts || {})
      );
      return historyThemeOverlap < 3;
    });
  } else if (mode === 'relaxed') {
    candidates = candidates.filter((question) => {
      const historyThemeOverlap = countOverlap(
        question.themeTags || [],
        Object.keys(history.themeCounts || {})
      );
      return historyThemeOverlap < 5;
    });
  }

  return candidates;
}

function countQuestionsByCategory(questions) {
  const counts = {
    Interests: 0,
    Skills: 0,
    'Work Style': 0,
    'Future Goals': 0
  };

  for (const question of questions) {
    const category = normalizeCategory(question.category);
    if (counts[category] !== undefined) {
      counts[category] += 1;
    }
  }

  return counts;
}

function chooseBestCandidate(candidates, topMajors, history, answerSignals, selectedQuestions) {
  if (!candidates.length) return null;

  return [...candidates].sort(
    (a, b) =>
      scoreQuestionCandidate(b, topMajors, history, answerSignals, selectedQuestions) -
      scoreQuestionCandidate(a, topMajors, history, answerSignals, selectedQuestions)
  )[0];
}

function fillMissingCategories(selectedQuestions, candidatePool, topMajors, history, answerSignals, targetPerCategory = TARGET_PER_CATEGORY, totalTarget = TOTAL_TARGET) {
  const counts = countQuestionsByCategory(selectedQuestions);
  const usedKeys = new Set(selectedQuestions.map((question) => question.similarityKey));
  const result = [...selectedQuestions];

  for (const category of CATEGORIES) {
    while (counts[category] < targetPerCategory && result.length < totalTarget) {
      const categoryCandidates = candidatePool.filter(
        (question) =>
          normalizeCategory(question.category) === category &&
          !usedKeys.has(question.similarityKey)
      );

      const bestCandidate = chooseBestCandidate(categoryCandidates, topMajors, history, answerSignals, result);
      if (!bestCandidate) break;

      result.push({
        ...bestCandidate,
        questionOrder: result.length + 1
      });

      usedKeys.add(bestCandidate.similarityKey);
      counts[category] += 1;
    }
  }

  return result;
}

function fillRemainingQuestions(selectedQuestions, candidatePool, topMajors, history, answerSignals, totalTarget = TOTAL_TARGET) {
  const usedKeys = new Set(selectedQuestions.map((question) => question.similarityKey));
  const result = [...selectedQuestions];

  while (result.length < totalTarget) {
    const remainingCandidates = candidatePool.filter(
      (candidate) => !usedKeys.has(candidate.similarityKey)
    );

    const bestCandidate = chooseBestCandidate(remainingCandidates, topMajors, history, answerSignals, result);
    if (!bestCandidate) break;

    result.push({
      ...bestCandidate,
      questionOrder: result.length + 1
    });

    usedKeys.add(bestCandidate.similarityKey);
  }

  return result;
}

function emergencyFillToTarget(selectedQuestions, candidatePool, totalTarget = TOTAL_TARGET) {
  const usedKeys = new Set(selectedQuestions.map((question) => question.similarityKey));
  const result = [...selectedQuestions];

  for (const candidate of candidatePool) {
    if (result.length >= totalTarget) break;
    if (usedKeys.has(candidate.similarityKey)) continue;

    result.push({
      ...candidate,
      questionOrder: result.length + 1
    });

    usedKeys.add(candidate.similarityKey);
  }

  return result;
}

function finalizeQuestionOrders(questions) {
  return questions.map((question, index) => ({
    ...question,
    questionOrder: index + 1
  }));
}

async function getStaticQuestionPool() {
  const questions = await all(
    `
      SELECT id, question_text, category, question_type, question_order
      FROM questions
      ORDER BY question_order ASC, id ASC
    `
  );

  const options = await all(
    `
      SELECT id, question_id, option_text, score, target_major, option_order
      FROM question_options
      ORDER BY question_id ASC, option_order ASC, id ASC
    `
  );

  const optionsByQuestionId = groupOptionsByQuestionId(options);

  return questions.map((question) =>
    buildQuestionProfile({
      id: question.id,
      questionText: question.question_text,
      category: normalizeCategory(question.category),
      questionType: question.question_type || 'multiple-choice',
      questionOrder: question.question_order,
      options: optionsByQuestionId[question.id] || [],
      source: 'db'
    })
  );
}

function pickBalancedQuestions(questionPool, targetPerCategory = TARGET_PER_CATEGORY) {
  const selected = [];
  const usedSimilarityKeys = new Set();

  for (const category of CATEGORIES) {
    const categoryQuestions = questionPool.filter(
      (question) =>
        normalizeCategory(question.category) === category &&
        !usedSimilarityKeys.has(question.similarityKey)
    );

    for (const question of categoryQuestions.slice(0, targetPerCategory)) {
      selected.push(question);
      usedSimilarityKeys.add(question.similarityKey);
    }
  }

  return finalizeQuestionOrders(selected);
}

async function saveSessionQuestions(sessionId, selectedQuestions) {
  const savedMap = {};

  for (let index = 0; index < selectedQuestions.length; index += 1) {
    const question = selectedQuestions[index];

    const sessionQuestionResult = await run(
      `
        INSERT INTO session_questions (
          session_id,
          question_id,
          question_text_snapshot,
          category,
          question_type,
          question_order,
          source,
          similarity_key
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        Number(sessionId),
        question.id || null,
        question.questionText,
        normalizeCategory(question.category),
        question.questionType || 'multiple-choice',
        index + 1,
        question.source || 'db',
        question.similarityKey || buildSimilarityKey(question.questionText)
      ]
    );

    savedMap[index + 1] = {
      sessionQuestionId: sessionQuestionResult.lastID,
      options: []
    };

    for (let optionIndex = 0; optionIndex < question.options.length; optionIndex += 1) {
      const option = question.options[optionIndex];

      const sessionOptionResult = await run(
        `
          INSERT INTO session_question_options (
            session_question_id,
            option_id,
            option_text,
            score,
            target_major,
            option_order
          ) VALUES (?, ?, ?, ?, ?, ?)
        `,
        [
          sessionQuestionResult.lastID,
          option.id || null,
          option.optionText,
          Number(option.score || 0),
          option.targetMajor,
          option.optionOrder || optionIndex + 1
        ]
      );

      savedMap[index + 1].options.push({
        sessionOptionId: sessionOptionResult.lastID
      });
    }
  }

  return savedMap;
}

function formatSelectedQuestions(selectedQuestions, savedSessionQuestionsMap = {}) {
  return selectedQuestions.map((question, index) => {
    const savedQuestion = savedSessionQuestionsMap[index + 1];

    return {
      id: savedQuestion?.sessionQuestionId || question.id || null,
      questionText: question.questionText,
      category: normalizeCategory(question.category),
      questionType: question.questionType || 'multiple-choice',
      questionOrder: index + 1,
      options: (question.options || []).map((option, optionIndex) => {
        const savedOption = savedQuestion?.options?.[optionIndex];

        return {
          id: savedOption?.sessionOptionId || option.id || null,
          optionText: option.optionText,
          score: option.score,
          targetMajor: option.targetMajor,
          optionOrder: option.optionOrder || optionIndex + 1
        };
      })
    };
  });
}

async function buildAdaptiveQuestionSet(userId) {
  const history = await getUserQuestionHistory(userId);
  const topMajors = await getLatestTopMajors(userId);
  const answerSignals = await getLatestAnswerSignals(userId);

  const staticPool = await getStaticQuestionPool();

  const filteredStaticPool = staticPool.filter(
    (question) =>
      !history.exactQuestionIds.has(Number(question.id)) &&
      !history.similarityKeys.has(question.similarityKey)
  );

  const prioritizedStaticPool = prioritizeQuestionsBySignals(
    shuffleArray(filteredStaticPool),
    topMajors,
    history,
    answerSignals,
    []
  );

  let selectedQuestions = pickBalancedQuestions(prioritizedStaticPool, TARGET_PER_CATEGORY);

  if (selectedQuestions.length < TOTAL_TARGET) {
    const dynamicQuestions = await generateDynamicQuestions();
    const strictDynamicCandidates = prioritizeQuestionsBySignals(
      buildDynamicCandidates(dynamicQuestions, history, 'strict'),
      topMajors,
      history,
      answerSignals,
      selectedQuestions
    );

    selectedQuestions = fillMissingCategories(
      selectedQuestions,
      strictDynamicCandidates,
      topMajors,
      history,
      answerSignals,
      TARGET_PER_CATEGORY,
      TOTAL_TARGET
    );

    selectedQuestions = finalizeQuestionOrders(
      fillRemainingQuestions(
        selectedQuestions,
        strictDynamicCandidates,
        topMajors,
        history,
        answerSignals,
        TOTAL_TARGET
      )
    );
  }

  if (selectedQuestions.length < TOTAL_TARGET) {
    const dynamicQuestions = await generateDynamicQuestions();
    const relaxedDynamicCandidates = prioritizeQuestionsBySignals(
      buildDynamicCandidates(dynamicQuestions, history, 'relaxed'),
      topMajors,
      history,
      answerSignals,
      selectedQuestions
    ).filter(
      (candidate) =>
        !selectedQuestions.some(
          (selected) => selected.similarityKey === candidate.similarityKey
        )
    );

    selectedQuestions = fillMissingCategories(
      selectedQuestions,
      relaxedDynamicCandidates,
      topMajors,
      history,
      answerSignals,
      TARGET_PER_CATEGORY,
      TOTAL_TARGET
    );

    selectedQuestions = finalizeQuestionOrders(
      fillRemainingQuestions(
        selectedQuestions,
        relaxedDynamicCandidates,
        topMajors,
        history,
        answerSignals,
        TOTAL_TARGET
      )
    );
  }

  if (selectedQuestions.length < TOTAL_TARGET) {
    const fallbackPool = FALLBACK_QUESTIONS.map((question, index) =>
      buildQuestionProfile({
        id: null,
        questionText: question.questionText,
        category: normalizeCategory(question.category),
        questionType: question.questionType || 'multiple-choice',
        questionOrder: index + 1,
        options: (question.options || []).map((option, optionIndex) => ({
          id: null,
          optionText: option.optionText,
          score: Number(option.score || 0),
          targetMajor: option.targetMajor,
          optionOrder: option.optionOrder || optionIndex + 1
        })),
        source: 'fallback'
      })
    ).filter(
      (candidate) =>
        !history.similarityKeys.has(candidate.similarityKey) &&
        !selectedQuestions.some(
          (selected) => selected.similarityKey === candidate.similarityKey
        )
    );

    selectedQuestions = fillMissingCategories(
      selectedQuestions,
      fallbackPool,
      topMajors,
      history,
      answerSignals,
      TARGET_PER_CATEGORY,
      TOTAL_TARGET
    );

    selectedQuestions = finalizeQuestionOrders(
      fillRemainingQuestions(
        selectedQuestions,
        fallbackPool,
        topMajors,
        history,
        answerSignals,
        TOTAL_TARGET
      )
    );
  }

  if (selectedQuestions.length < TOTAL_TARGET) {
    const emergencyPool = FALLBACK_QUESTIONS.map((question, index) =>
      buildQuestionProfile({
        id: null,
        questionText: question.questionText,
        category: normalizeCategory(question.category),
        questionType: question.questionType || 'multiple-choice',
        questionOrder: index + 1,
        options: (question.options || []).map((option, optionIndex) => ({
          id: null,
          optionText: option.optionText,
          score: Number(option.score || 0),
          targetMajor: option.targetMajor,
          optionOrder: option.optionOrder || optionIndex + 1
        })),
        source: 'emergency-fallback'
      })
    ).filter(
      (candidate) =>
        !selectedQuestions.some(
          (selected) => selected.similarityKey === candidate.similarityKey
        )
    );

    selectedQuestions = finalizeQuestionOrders(
      emergencyFillToTarget(selectedQuestions, emergencyPool, TOTAL_TARGET)
    );
  }

  if (selectedQuestions.length === 0) {
    selectedQuestions = pickBalancedQuestions(
      FALLBACK_QUESTIONS.map((question, index) =>
        buildQuestionProfile({
          id: null,
          questionText: question.questionText,
          category: normalizeCategory(question.category),
          questionType: question.questionType || 'multiple-choice',
          questionOrder: index + 1,
          options: (question.options || []).map((option, optionIndex) => ({
            id: null,
            optionText: option.optionText,
            score: Number(option.score || 0),
            targetMajor: option.targetMajor,
            optionOrder: option.optionOrder || optionIndex + 1
          })),
          source: 'fallback'
        })
      ),
      TARGET_PER_CATEGORY
    );
  }

  const strongestMajorSignals = {
    topMajors: topMajors.slice(0, 3),
    answerSignals
  };

  const sessionId = await createAssessmentSession(userId, strongestMajorSignals);
  const savedSessionQuestionsMap = await saveSessionQuestions(sessionId, selectedQuestions);

  return {
    sessionId,
    questions: formatSelectedQuestions(selectedQuestions, savedSessionQuestionsMap)
  };
}

router.get('/', async (req, res) => {
  try {
    const shouldRefresh = req.query.refresh === '1';
    const userId = req.query.userId;

    if (userId && !Number.isNaN(Number(userId))) {
      const adaptiveSet = await buildAdaptiveQuestionSet(Number(userId));

      return res.json({
        success: true,
        count: adaptiveSet.questions.length,
        sessionId: adaptiveSet.sessionId,
        data: adaptiveSet.questions
      });
    }

    if (shouldRefresh) {
      const dynamicQuestions = await generateDynamicQuestions();

      await run('DELETE FROM question_options');
      await run('DELETE FROM questions');
      await run('DELETE FROM sqlite_sequence WHERE name="question_options"');
      await run('DELETE FROM sqlite_sequence WHERE name="questions"');

      for (let index = 0; index < dynamicQuestions.length; index += 1) {
        const question = dynamicQuestions[index];
        const questionResult = await run(
          `
            INSERT INTO questions (question_text, category, question_type, question_order)
            VALUES (?, ?, ?, ?)
          `,
          [
            question.questionText,
            question.category,
            question.questionType,
            question.questionOrder || index + 1
          ]
        );

        for (let optionIndex = 0; optionIndex < question.options.length; optionIndex += 1) {
          const option = question.options[optionIndex];
          await run(
            `
              INSERT INTO question_options (
                question_id,
                option_text,
                score,
                target_major,
                option_order
              ) VALUES (?, ?, ?, ?, ?)
            `,
            [
              questionResult.lastID,
              option.optionText,
              option.score,
              option.targetMajor,
              option.optionOrder || optionIndex + 1
            ]
          );
        }
      }
    }

    return getQuestionsPayload(res);
  } catch (error) {
    console.error('Failed to load questions:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to load questions'
    });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const dynamicQuestions = await generateDynamicQuestions();

    await run('DELETE FROM question_options');
    await run('DELETE FROM questions');
    await run('DELETE FROM sqlite_sequence WHERE name="question_options"');
    await run('DELETE FROM sqlite_sequence WHERE name="questions"');

    for (let index = 0; index < dynamicQuestions.length; index += 1) {
      const question = dynamicQuestions[index];
      const questionResult = await run(
        `
          INSERT INTO questions (question_text, category, question_type, question_order)
          VALUES (?, ?, ?, ?)
        `,
        [
          question.questionText,
          question.category,
          question.questionType,
          question.questionOrder || index + 1
        ]
      );

      for (let optionIndex = 0; optionIndex < question.options.length; optionIndex += 1) {
        const option = question.options[optionIndex];
        await run(
          `
            INSERT INTO question_options (
              question_id,
              option_text,
              score,
              target_major,
              option_order
            ) VALUES (?, ?, ?, ?, ?)
          `,
          [
            questionResult.lastID,
            option.optionText,
            option.score,
            option.targetMajor,
            option.optionOrder || optionIndex + 1
          ]
        );
      }
    }

    return getQuestionsPayload(res);
  } catch (error) {
    console.error('Failed to regenerate questions:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to regenerate questions'
    });
  }
});

module.exports = router;