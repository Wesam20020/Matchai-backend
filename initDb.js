const fs = require('fs');
const path = require('path');
const db = require('./db');
const { FALLBACK_QUESTIONS } = require('../services/geminiService');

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

async function ensureResultsColumns() {
  const columns = await new Promise((resolve, reject) => {
    db.all('PRAGMA table_info(results)', [], (err, rows) => {
      if (err) reject(err);
      else resolve(rows.map((row) => row.name));
    });
  });

  const requiredColumns = {
    major_description: 'TEXT',
    study_plan: 'TEXT',
    subject_explanations: 'TEXT',
    career_paths: 'TEXT',
    top_majors: 'TEXT'
  };

  for (const [name, type] of Object.entries(requiredColumns)) {
    if (!columns.includes(name)) {
      await run(`ALTER TABLE results ADD COLUMN ${name} ${type}`);
    }
  }
}

async function ensureQuestionsColumns() {
  const columns = await new Promise((resolve, reject) => {
    db.all('PRAGMA table_info(questions)', [], (err, rows) => {
      if (err) reject(err);
      else resolve(rows.map((row) => row.name));
    });
  });

  if (!columns.includes('question_type')) {
    await run(`ALTER TABLE questions ADD COLUMN question_type TEXT DEFAULT 'multiple-choice'`);
  }
}

async function seedFallbackQuestionsIfEmpty() {
  const row = await get('SELECT COUNT(*) as count FROM questions');
  if (row.count >= 20) return;

  await run('DELETE FROM question_options');
  await run('DELETE FROM questions');
  await run('DELETE FROM sqlite_sequence WHERE name="question_options"');
  await run('DELETE FROM sqlite_sequence WHERE name="questions"');

  for (let i = 0; i < FALLBACK_QUESTIONS.length; i += 1) {
    const question = FALLBACK_QUESTIONS[i];
    const questionResult = await run(
      'INSERT INTO questions (question_text, category, question_type, question_order) VALUES (?, ?, ?, ?)',
      [question.questionText, question.category, question.questionType, i + 1]
    );

    for (let optionIndex = 0; optionIndex < question.options.length; optionIndex += 1) {
      const option = question.options[optionIndex];
      await run(
        `INSERT INTO question_options (question_id, option_text, score, target_major, option_order)
         VALUES (?, ?, ?, ?, ?)`,
        [questionResult.lastID, option.optionText, option.score, option.targetMajor, optionIndex + 1]
      );
    }
  }
}

async function initDb() {
  const schemaPath = path.join(__dirname, '..', 'schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');

  await new Promise((resolve, reject) => {
    db.exec(schemaSql, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });

  await ensureQuestionsColumns();
  await ensureResultsColumns();
  await seedFallbackQuestionsIfEmpty();

  console.log('Database initialized successfully');
}

module.exports = initDb;
