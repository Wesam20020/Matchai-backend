const express = require('express');
const db = require('../config/db');
const { authenticateToken } = require('../middleware/authMiddleware');
const { adminOnly } = require('../middleware/adminOnly');

const router = express.Router();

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

function toRole(isAdmin) {
  return Number(isAdmin) === 1 ? 'admin' : 'user';
}

function escapeCsv(value) {
  const text = String(value ?? '');
  if (text.includes(',') || text.includes('"') || text.includes('\n')) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildLast7DaysSeries(rowsMap = {}) {
  const series = [];
  const now = new Date();

  for (let i = 6; i >= 0; i -= 1) {
    const date = new Date(now);
    date.setDate(now.getDate() - i);
    const key = date.toISOString().slice(0, 10);

    series.push({
      label: key,
      value: Number(rowsMap[key] || 0)
    });
  }

  return series;
}

router.use(authenticateToken, adminOnly);

router.get('/dashboard', async (req, res) => {
  try {
    const page = Math.max(Number(req.query.page || 1), 1);
    const pageSize = Math.max(Number(req.query.pageSize || 8), 1);
    const search = String(req.query.search || '').trim();
    const offset = (page - 1) * pageSize;
    const searchLike = `%${search}%`;

    const [
      totalUsersRow,
      totalAttemptsRow,
      mostRecommendedMajors,
      latestRegistrationRow,
      recentRegistrations,
      recentAssessments,
      recentResults,
      allTimelineRows,
      filteredUsersCountRow,
      usersRows,
      attemptsLast7DaysRows,
      registrationsLast7DaysRows,
      recommendationTrendRows
    ] = await Promise.all([
      get(`SELECT COUNT(*) AS totalUsers FROM users`),
      get(`SELECT COUNT(*) AS totalAttempts FROM results`),
      all(`
        SELECT recommended_major AS major, COUNT(*) AS count
        FROM results
        GROUP BY recommended_major
        ORDER BY count DESC
        LIMIT 5
      `),
      get(`
        SELECT created_at
        FROM users
        ORDER BY created_at DESC, id DESC
        LIMIT 1
      `),
      all(`
        SELECT id, name, email, created_at
        FROM users
        ORDER BY created_at DESC, id DESC
        LIMIT 5
      `),
      all(`
        SELECT r.id, r.user_id, u.name, u.email, r.recommended_major, r.created_at
        FROM results r
        INNER JOIN users u ON u.id = r.user_id
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT 5
      `),
      all(`
        SELECT r.id, r.user_id, u.name, u.email, r.recommended_major, r.created_at
        FROM results r
        INNER JOIN users u ON u.id = r.user_id
        ORDER BY r.created_at DESC, r.id DESC
        LIMIT 5
      `),
      all(`
        SELECT 'registration' AS type, u.id, u.name, u.email, NULL AS recommended_major, u.created_at AS timestamp
        FROM users u
        UNION ALL
        SELECT 'assessment' AS type, r.id, u.name, u.email, r.recommended_major, r.created_at AS timestamp
        FROM results r
        INNER JOIN users u ON u.id = r.user_id
        ORDER BY timestamp DESC
        LIMIT 12
      `),
      get(
        `
          SELECT COUNT(*) AS totalFilteredUsers
          FROM (
            SELECT
              u.id,
              u.name,
              u.email,
              MAX(r.created_at) AS latest_attempt_at,
              (
                SELECT r2.recommended_major
                FROM results r2
                WHERE r2.user_id = u.id
                ORDER BY r2.created_at DESC, r2.id DESC
                LIMIT 1
              ) AS latest_recommended_major
            FROM users u
            LEFT JOIN results r ON r.user_id = u.id
            GROUP BY u.id
          ) q
          WHERE
            ? = ''
            OR q.name LIKE ?
            OR q.email LIKE ?
            OR COALESCE(q.latest_recommended_major, '') LIKE ?
        `,
        [search, searchLike, searchLike, searchLike]
      ),
      all(
        `
          SELECT *
          FROM (
            SELECT
              u.id,
              u.name,
              u.email,
              u.is_admin,
              u.created_at AS joined_at,
              COUNT(r.id) AS attempts,
              MAX(r.created_at) AS latest_attempt_at,
              (
                SELECT r2.recommended_major
                FROM results r2
                WHERE r2.user_id = u.id
                ORDER BY r2.created_at DESC, r2.id DESC
                LIMIT 1
              ) AS latest_recommended_major
            FROM users u
            LEFT JOIN results r ON r.user_id = u.id
            GROUP BY u.id
          ) q
          WHERE
            ? = ''
            OR q.name LIKE ?
            OR q.email LIKE ?
            OR COALESCE(q.latest_recommended_major, '') LIKE ?
          ORDER BY COALESCE(q.latest_attempt_at, q.joined_at) DESC, q.id DESC
          LIMIT ? OFFSET ?
        `,
        [search, searchLike, searchLike, searchLike, pageSize, offset]
      ),
      all(`
        SELECT DATE(created_at) AS day, COUNT(*) AS count
        FROM results
        WHERE DATE(created_at) >= DATE('now', '-6 days')
        GROUP BY DATE(created_at)
        ORDER BY day ASC
      `),
      all(`
        SELECT DATE(created_at) AS day, COUNT(*) AS count
        FROM users
        WHERE DATE(created_at) >= DATE('now', '-6 days')
        GROUP BY DATE(created_at)
        ORDER BY day ASC
      `),
      all(`
        SELECT recommended_major AS label, COUNT(*) AS value
        FROM results
        GROUP BY recommended_major
        ORDER BY value DESC
        LIMIT 8
      `)
    ]);

    const attemptsMap = Object.fromEntries(
      attemptsLast7DaysRows.map((row) => [row.day, Number(row.count)])
    );

    const registrationsMap = Object.fromEntries(
      registrationsLast7DaysRows.map((row) => [row.day, Number(row.count)])
    );

    const totalFilteredUsers = Number(filteredUsersCountRow?.totalFilteredUsers || 0);
    const totalPages = Math.max(Math.ceil(totalFilteredUsers / pageSize), 1);

    return res.json({
      success: true,
      message: 'Admin dashboard fetched successfully',
      data: {
        summary: {
          totalUsers: Number(totalUsersRow?.totalUsers || 0),
          totalAttempts: Number(totalAttemptsRow?.totalAttempts || 0),
          mostRecommendedMajors: mostRecommendedMajors.map((item) => ({
            major: item.major,
            count: Number(item.count)
          })),
          latestRegistrationAt: latestRegistrationRow?.created_at || null,
          recentActivityCount: allTimelineRows.length
        },
        users: usersRows.map((user) => ({
          id: user.id,
          name: user.name,
          email: user.email,
          role: toRole(user.is_admin),
          attempts: Number(user.attempts || 0),
          latestRecommendedMajor: user.latest_recommended_major || '—',
          latestAttemptAt: user.latest_attempt_at || null,
          joinedAt: user.joined_at
        })),
        usersMeta: {
          page,
          pageSize,
          totalFilteredUsers,
          totalPages,
          hasPreviousPage: page > 1,
          hasNextPage: page < totalPages
        },
        recentActivity: allTimelineRows.map((item) => ({
          id: item.id,
          title:
            item.type === 'registration'
              ? `${item.name} joined the platform`
              : `${item.name} submitted an assessment`,
          description:
            item.type === 'registration'
              ? item.email
              : item.recommended_major || 'Assessment recorded',
          status: item.type,
          timestamp: item.timestamp
        })),
        activity: {
          recentRegistrations: recentRegistrations.map((user) => ({
            id: user.id,
            name: user.name,
            email: user.email,
            createdAt: user.created_at
          })),
          recentAssessments: recentAssessments.map((item) => ({
            id: item.id,
            title: `${item.name} submitted an assessment`,
            description: item.recommended_major || 'Recommendation generated',
            recommendedMajor: item.recommended_major,
            createdAt: item.created_at
          })),
          recentResults: recentResults.map((item) => ({
            id: item.id,
            title: `${item.name} received a recommendation`,
            description: item.recommended_major || 'Result available',
            recommendedMajor: item.recommended_major,
            createdAt: item.created_at
          }))
        },
        analytics: {
          recommendationTrends: recommendationTrendRows.map((item) => ({
            label: item.label,
            value: Number(item.value)
          })),
          attemptsLast7Days: buildLast7DaysSeries(attemptsMap),
          registrationsLast7Days: buildLast7DaysSeries(registrationsMap)
        }
      }
    });
  } catch (error) {
    console.error('Failed to fetch admin dashboard:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch admin dashboard'
    });
  }
});

router.get('/users/export', async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const searchLike = `%${search}%`;

    const rows = await all(
      `
        SELECT *
        FROM (
          SELECT
            u.id,
            u.name,
            u.email,
            u.is_admin,
            u.created_at AS joined_at,
            COUNT(r.id) AS attempts,
            MAX(r.created_at) AS latest_attempt_at,
            (
              SELECT r2.recommended_major
              FROM results r2
              WHERE r2.user_id = u.id
              ORDER BY r2.created_at DESC, r2.id DESC
              LIMIT 1
            ) AS latest_recommended_major
          FROM users u
          LEFT JOIN results r ON r.user_id = u.id
          GROUP BY u.id
        ) q
        WHERE
          ? = ''
          OR q.name LIKE ?
          OR q.email LIKE ?
          OR COALESCE(q.latest_recommended_major, '') LIKE ?
        ORDER BY COALESCE(q.latest_attempt_at, q.joined_at) DESC, q.id DESC
      `,
      [search, searchLike, searchLike, searchLike]
    );

    const header = [
      'User ID',
      'Name',
      'Email',
      'Role',
      'Attempts',
      'Latest Recommended Major',
      'Latest Attempt At',
      'Joined At'
    ];

    const lines = [
      header.join(','),
      ...rows.map((row) =>
        [
          row.id,
          escapeCsv(row.name),
          escapeCsv(row.email),
          escapeCsv(toRole(row.is_admin)),
          row.attempts || 0,
          escapeCsv(row.latest_recommended_major || ''),
          escapeCsv(row.latest_attempt_at || ''),
          escapeCsv(row.joined_at || '')
        ].join(',')
      )
    ];

    const csv = lines.join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="admin-users.csv"');
    return res.status(200).send(csv);
  } catch (error) {
    console.error('Failed to export users CSV:', error);
    return res.status(500).json({
      success: false,
      message: 'Failed to export users CSV'
    });
  }
});

module.exports = router;