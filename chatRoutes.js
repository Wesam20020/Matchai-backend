const express = require('express');
const router = express.Router();
const db = require('../config/db');
const { generateChatReply } = require('../services/geminiService');

router.post('/', (req, res) => {
  try {
    const { userId, message } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: 'userId is required'
      });
    }

    if (Number.isNaN(Number(userId))) {
      return res.status(400).json({
        success: false,
        message: 'userId must be a valid number'
      });
    }

    if (!message) {
      return res.status(400).json({
        success: false,
        message: 'message is required'
      });
    }

    if (typeof message !== 'string') {
      return res.status(400).json({
        success: false,
        message: 'message must be a string'
      });
    }

    if (message.trim().length === 0) {
      return res.status(400).json({
        success: false,
        message: 'message cannot be empty'
      });
    }

    if (message.trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: 'message is too long'
      });
    }

    const sql = `
      SELECT recommended_major, explanation
      FROM results
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT 1
    `;

    db.get(sql, [Number(userId)], async (err, row) => {
      if (err) {
        console.error('Failed to fetch recommendation context:', err);
        return res.status(500).json({
          success: false,
          message: 'Failed to fetch recommendation context'
        });
      }

      if (!row) {
        return res.status(404).json({
          success: false,
          message: 'No recommendation found for this user'
        });
      }

      try {
        const reply = await generateChatReply(
          row.recommended_major,
          row.explanation,
          message.trim()
        );

        return res.json({
          success: true,
          message: 'Chat reply generated successfully',
          data: {
            recommendedMajor: row.recommended_major,
            reply,
            timestamp: new Date().toISOString()
          }
        });
      } catch (chatError) {
        console.error('Gemini chat error:', chatError);
        return res.status(500).json({
          success: false,
          message: 'Failed to generate chat reply'
        });
      }
    });
  } catch (error) {
    console.error('Error in chat route:', error);
    return res.status(500).json({
      success: false,
      message: 'Internal server error'
    });
  }
});

module.exports = router;