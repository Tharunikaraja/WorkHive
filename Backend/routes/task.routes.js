const express = require("express");
const pool = require("../db");
const authMiddleware = require("../middleware/auth.middleware");

const router = express.Router();

// =====================================================
// 🧠 GET USER CONTEXT
// =====================================================
async function getUser(userId) {
  const user = await pool.query(
    "SELECT id, role, organization_id FROM users WHERE id=$1",
    [userId]
  );
  return user.rows[0];
}

// =====================================================
// 📌 CREATE TASK
// ADMIN → assign anyone in org
// MEMBER → self tasks only
// =====================================================
router.post("/create", authMiddleware, async (req, res) => {
  const { title, description, assignedTo } = req.body;

  if (!title || title.trim().length < 3) {
    return res.status(400).json({ msg: "Title too short" });
  }

  try {
    const user = await getUser(req.user.id);

    if (!user?.organization_id) {
      return res.status(400).json({ msg: "User not in organization" });
    }

    let finalAssignedTo = req.user.id;

    // ADMIN can assign to others
    if (user.role === "ADMIN" && assignedTo) {
      finalAssignedTo = assignedTo;
    }

    // MEMBER restriction
    if (user.role !== "ADMIN" && assignedTo && assignedTo !== req.user.id) {
      return res.status(403).json({
        msg: "Members can only assign tasks to themselves",
      });
    }

    // OPTIONAL SAFETY: verify assigned user exists in same org
    const assignedUser = await pool.query(
      "SELECT id FROM users WHERE id=$1 AND organization_id=$2",
      [finalAssignedTo, user.organization_id]
    );

    if (assignedUser.rows.length === 0) {
      return res.status(400).json({ msg: "Invalid assigned user" });
    }

    const task = await pool.query(
      `INSERT INTO tasks 
      (title, description, organization_id, created_by, assigned_to)
      VALUES ($1,$2,$3,$4,$5)
      RETURNING *`,
      [
        title,
        description,
        user.organization_id,
        req.user.id,
        finalAssignedTo,
      ]
    );

    res.status(201).json({
      msg: "Task created",
      task: task.rows[0],
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 📌 GET ALL TASKS (ORG ONLY)
// =====================================================
router.get("/", authMiddleware, async (req, res) => {
  try {
    const user = await getUser(req.user.id);

    if (!user?.organization_id) {
      return res.status(400).json({ msg: "No organization found" });
    }

    const tasks = await pool.query(
      `SELECT * FROM tasks
       WHERE organization_id=$1
       ORDER BY created_at DESC`,
      [user.organization_id]
    );

    res.json({ tasks: tasks.rows });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 📌 UPDATE TASK STATUS
// ADMIN + ASSIGNED MEMBER ONLY
// =====================================================
router.put("/status/:id", authMiddleware, async (req, res) => {
  const { status } = req.body;
  const taskId = req.params.id;

  const allowed = ["TODO", "IN_PROGRESS", "DONE"];

  if (!allowed.includes(status)) {
    return res.status(400).json({ msg: "Invalid status" });
  }

  try {
    const user = await getUser(req.user.id);

    const task = await pool.query(
      `SELECT * FROM tasks
       WHERE id=$1 AND organization_id=$2`,
      [taskId, user.organization_id]
    );

    console.debug && console.debug('status update - req.user:', req.user, 'fetched user:', user, 'task rows:', task.rows);

    if (task.rows.length === 0) {
      return res.status(404).json({ msg: "Task not found" });
    }

    const isAdmin = user.role === "ADMIN";
    const isAssigned = Number(task.rows[0].assigned_to) === Number(req.user.id) || Number(task.rows[0].created_by) === Number(req.user.id);

    if (!isAdmin && !isAssigned) {
      console.debug && console.debug('status update denied - isAdmin:', isAdmin, 'isAssigned:', isAssigned, 'req.user.id:', req.user.id);
      return res.status(403).json({ msg: "Not allowed" });
    }

    const updated = await pool.query(
      `UPDATE tasks
       SET status=$1
       WHERE id=$2
       RETURNING *`,
      [status, taskId]
    );

    res.json({
      msg: "Status updated",
      task: updated.rows[0],
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 📌 EDIT TASK (ADMIN ONLY)
// =====================================================
router.put("/edit/:id", authMiddleware, async (req, res) => {
  const { title, description, assignedTo } = req.body;
  const taskId = req.params.id;

  try {
    const user = await getUser(req.user.id);

    if (user.role !== "ADMIN") {
      return res.status(403).json({ msg: "Only admin can edit tasks" });
    }

    const updated = await pool.query(
      `UPDATE tasks
       SET title=$1, description=$2, assigned_to=$3
       WHERE id=$4 AND organization_id=$5
       RETURNING *`,
      [title, description, assignedTo, taskId, user.organization_id]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ msg: "Task not found" });
    }

    res.json({
      msg: "Task updated",
      task: updated.rows[0],
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 📌 DELETE TASK (ADMIN ONLY)
// =====================================================
router.delete("/:id", authMiddleware, async (req, res) => {
  const taskId = req.params.id;

  try {
    const user = await getUser(req.user.id);

    if (user.role !== "ADMIN") {
      return res.status(403).json({ msg: "Only admin can delete tasks" });
    }

    const deleted = await pool.query(
      `DELETE FROM tasks
       WHERE id=$1 AND organization_id=$2
       RETURNING *`,
      [taskId, user.organization_id]
    );

    if (deleted.rows.length === 0) {
      return res.status(404).json({ msg: "Task not found" });
    }

    res.json({ msg: "Task deleted" });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;