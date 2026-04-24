const express = require("express");
const pool = require("../db");
const bcrypt = require("bcrypt");
const authMiddleware = require("../middleware/auth.middleware");

const router = express.Router();

// ================= VALIDATORS =================
const isEmail = (email) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const isStrongPassword = (password) =>
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/.test(password);

// =====================================================
// 🏢 CREATE ORGANIZATION + ADMIN (FULL ONBOARDING)
// =====================================================
router.post("/create-org", async (req, res) => {
  const { name, email, mobile, password, orgName } = req.body;

  if (!name || !email || !password || !orgName) {
    return res.status(400).json({ msg: "Missing required fields" });
  }

  if (!isEmail(email)) {
    return res.status(400).json({ msg: "Invalid email" });
  }

  if (!isStrongPassword(password)) {
    return res.status(400).json({
      msg:
        "Password must be 8+ chars with uppercase, lowercase, number & special character",
    });
  }

  try {
    // check user exists
    const exists = await pool.query(
      "SELECT id FROM users WHERE email=$1",
      [email]
    );

    if (exists.rows.length > 0) {
      return res.status(400).json({ msg: "User already exists" });
    }

    const hashed = await bcrypt.hash(password, 10);

    // 1️⃣ create admin user
    const userResult = await pool.query(
      `INSERT INTO users (name, email, mobile, password, role)
       VALUES ($1,$2,$3,$4,'ADMIN')
       RETURNING id`,
      [name, email, mobile, hashed]
    );

    const userId = userResult.rows[0].id;

    // 2️⃣ create org
    const orgResult = await pool.query(
      `INSERT INTO organizations (name, owner_id)
       VALUES ($1,$2)
       RETURNING id`,
      [orgName, userId]
    );

    const orgId = orgResult.rows[0].id;

    // 3️⃣ link admin to org
    await pool.query(
      `UPDATE users SET organization_id=$1 WHERE id=$2`,
      [orgId, userId]
    );

    res.status(201).json({
      msg: "Organization created successfully",
      adminId: userId,
      organizationId: orgId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 📩 JOIN REQUEST (MEMBER → ORG)
// =====================================================
router.post("/join-request", authMiddleware, async (req, res) => {
  // Accept either organizationId or organizationName
  const { organizationId, organizationName } = req.body;

  const userId = req.user.id;
  const email = req.user.email;

  if (!organizationId && !organizationName) {
    return res.status(400).json({ msg: "Organization required" });
  }

  try {
    let org;
    if (organizationId) {
      org = await pool.query(
        "SELECT id FROM organizations WHERE id=$1",
        [organizationId]
      );
    } else {
      // find by name (case-insensitive)
      org = await pool.query(
        `SELECT id FROM organizations WHERE LOWER(name)=LOWER($1) LIMIT 1`,
        [organizationName]
      );
    }

    if (org.rows.length === 0) {
      return res.status(404).json({ msg: "Organization not found" });
    }

    const orgId = org.rows[0].id;

    const existing = await pool.query(
      `SELECT id FROM invites
       WHERE email=$1 AND organization_id=$2 AND status='PENDING'`,
      [email, orgId]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({ msg: "Already requested" });
    }

    const invite = await pool.query(
      `INSERT INTO invites (email, organization_id, invited_by)
       VALUES ($1,$2,$3)
       RETURNING *`,
      [email, orgId, userId]
    );

    res.status(201).json({
      msg: "Join request sent",
      request: invite.rows[0],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 👀 GET PENDING REQUESTS (ADMIN ONLY)
// =====================================================
router.get("/requests/:orgId", authMiddleware, async (req, res) => {
  const { orgId } = req.params;

  try {
    const me = await pool.query(
      "SELECT role, organization_id FROM users WHERE id=$1",
      [req.user.id]
    );

    if (
      me.rows.length === 0 ||
      me.rows[0].role !== "ADMIN" ||
      me.rows[0].organization_id != orgId
    ) {
      return res.status(403).json({ msg: "Not authorized" });
    }

    const requests = await pool.query(
      `SELECT * FROM invites
       WHERE organization_id=$1 AND status='PENDING'`,
      [orgId]
    );

    // Return rows but include a stable invite_id alias to avoid frontend field-name mismatches
    const mapped = requests.rows.map(r => ({ ...r, invite_id: r.id }));
    console.debug && console.debug('requests rows mapped:', mapped[0]);
    res.json({ requests: mapped });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// ✅ APPROVE REQUEST
// =====================================================
router.post("/approve", authMiddleware, async (req, res) => {
  // Accept multiple possible field names from the client
  const email = req.body.email || req.body.userEmail || req.body.emailAddress;
  const organizationId = req.body.organizationId || req.body.organization_id || req.body.orgId;
  const inviteId = req.body.inviteId || req.body.invite_id || req.body.id || req.body.request_id;
  const action = req.body.action || req.body.act;

  if (!inviteId || !organizationId) {
    return res.status(400).json({ msg: 'inviteId and organizationId required' });
  }

  try {
    const me = await pool.query(
      "SELECT role, organization_id FROM users WHERE id=$1",
      [req.user.id]
    );

    if (
      me.rows.length === 0 ||
      me.rows[0].role !== "ADMIN" ||
      Number(me.rows[0].organization_id) !== Number(organizationId)
    ) {
      return res.status(403).json({ msg: "Not allowed" });
    }

    if (action === 'reject') {
      await pool.query(`UPDATE invites SET status='REJECTED' WHERE id=$1`, [inviteId]);
      return res.json({ msg: 'Request rejected' });
    }

    // default: approve
    await pool.query(`UPDATE invites SET status='ACCEPTED' WHERE id=$1`, [inviteId]);

    if (!email) {
      return res.status(400).json({ msg: 'email required to add user to organization' });
    }

    const updated = await pool.query(
      `UPDATE users
       SET organization_id=$1
       WHERE email=$2
       RETURNING id, name, email, organization_id, role`,
      [organizationId, email]
    );

    if (updated.rows.length === 0) {
      return res.status(404).json({ msg: "User not found" });
    }

    res.json({
      msg: "User added to organization",
      user: updated.rows[0],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;