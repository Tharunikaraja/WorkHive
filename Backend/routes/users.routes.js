const express = require('express');
const pool = require('../db');
const authMiddleware = require('../middleware/auth.middleware');

const router = express.Router();

// GET /api/users - return users in the same organization as requester
router.get('/', authMiddleware, async (req, res) => {
  try {
    const me = await pool.query(
      'SELECT organization_id FROM users WHERE id=$1',
      [req.user.id]
    );

    if (me.rows.length === 0 || !me.rows[0].organization_id) {
      return res.json([]);
    }

    const orgId = me.rows[0].organization_id;

    const users = await pool.query(
      `SELECT id, name, email, role FROM users WHERE organization_id=$1 ORDER BY name`,
      [orgId]
    );

    return res.json(users.rows);
  } catch (err) {
    console.error('users.route error:', err.message || err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
