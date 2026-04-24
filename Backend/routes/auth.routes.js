const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const nodemailer = require("nodemailer");
const pool = require("../db");

const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");

// ================= VALIDATORS =================
const isEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

// Strong password:
// min 8 chars, 1 uppercase, 1 lowercase, 1 number, 1 special char
const isStrongPassword = (password) => {
  return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&]).{8,}$/.test(password);
};

// ================= MAILER =================
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL,
    pass: process.env.EMAIL_PASS,
  },
});

// =====================================================
// 🟢 SIGNUP
// =====================================================
router.post("/signup", async (req, res) => {
  const { name, email, mobile, password } = req.body;

  if (!name || !email || !password)
    return res.status(400).json({ msg: "Missing fields" });

  if (!isEmail(email))
    return res.status(400).json({ msg: "Invalid email format" });

  if (!isStrongPassword(password)) {
    return res.status(400).json({
      msg: "Password must be 8+ chars with uppercase, lowercase, number, special character",
    });
  }

  try {
    const exists = await pool.query(
      "SELECT id FROM users WHERE email=$1",
      [email]
    );

    if (exists.rows.length > 0)
      return res.status(400).json({ msg: "User already exists" });

    const hashed = await bcrypt.hash(password, 10);

    const user = await pool.query(
      `INSERT INTO users (name, email, mobile, password)
       VALUES ($1,$2,$3,$4)
       RETURNING id, name, email, role, organization_id`,
      [name, email, mobile, hashed]
    );

    res.status(201).json({
      msg: "Signup successful",
      user: user.rows[0],
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 🔐 LOGIN
// =====================================================
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password)
    return res.status(400).json({ msg: "Missing fields" });

  try {
    const result = await pool.query(
      "SELECT * FROM users WHERE email=$1",
      [email]
    );

    if (result.rows.length === 0)
      return res.status(400).json({ msg: "User not found" });

    const user = result.rows[0];

    const match = await bcrypt.compare(password, user.password);

    if (!match)
      return res.status(400).json({ msg: "Invalid credentials" });

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        organization_id: user.organization_id,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organization_id: user.organization_id,
      },
    });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// 📩 FORGOT PASSWORD (SEND OTP)
// =====================================================
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ msg: 'Email is required' });

  try {
    const result = await pool.query(
      "SELECT id FROM users WHERE email=$1",
      [email]
    );

    if (result.rows.length === 0)
      return res.status(400).json({ msg: "User not found" });

    const otp = Math.floor(100000 + Math.random() * 900000);
    const expiry = new Date(Date.now() + 10 * 60000);

    await pool.query(
      `UPDATE users SET otp=$1, otp_expiry=$2 WHERE email=$3`,
      [otp, expiry, email]
    );

    // attempt to send email but do not fail the whole request if mailer isn't configured
    try {
      await transporter.sendMail({
        from: process.env.EMAIL,
        to: email,
        subject: "WorkHive OTP",
        text: `Your OTP is ${otp}`,
      });
      return res.json({ msg: "OTP sent to email" });
    } catch (mailErr) {
      console.warn('Failed to send OTP email:', mailErr.message || mailErr);
      return res.json({ msg: 'OTP generated but failed to send email' });
    }

  } catch (err) {
    console.error('forgot-password error:', err);
    res.status(500).json({ error: err.message });
  }
});

// =====================================================
// ✅ VERIFY OTP
// =====================================================
router.post("/verify-otp", async (req, res) => {
  const { email, otp } = req.body;

  try {
    const result = await pool.query(
      "SELECT otp, otp_expiry FROM users WHERE email=$1",
      [email]
    );

    if (result.rows.length === 0)
      return res.status(400).json({ msg: "User not found" });

    const user = result.rows[0];

    if (user.otp != otp)
      return res.status(400).json({ msg: "Invalid OTP" });

    if (new Date() > new Date(user.otp_expiry))
      return res.status(400).json({ msg: "OTP expired" });

    res.json({ msg: "OTP verified" });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

  // =====================================================
  // 👤 GET CURRENT USER (from token)
  // =====================================================
  router.get('/me', authMiddleware, async (req, res) => {
    try {
      const result = await pool.query(
        'SELECT id, name, email, role, organization_id, mobile FROM users WHERE id=$1',
        [req.user.id]
      );

      if (result.rows.length === 0) return res.status(404).json({ msg: 'User not found' });

      return res.json({ user: result.rows[0] });
    } catch (err) {
      console.error('/me error:', err.message || err);
      res.status(500).json({ error: err.message });
    }
  });

// =====================================================
// 🔁 RESET PASSWORD
// =====================================================
router.post("/reset-password", async (req, res) => {
  const { email, newPassword } = req.body;

  if (!isStrongPassword(newPassword)) {
    return res.status(400).json({
      msg: "Weak password (8+ chars, upper, lower, number, special char required)",
    });
  }

  try {
    const hashed = await bcrypt.hash(newPassword, 10);

    await pool.query(
      `UPDATE users 
       SET password=$1, otp=NULL, otp_expiry=NULL
       WHERE email=$2`,
      [hashed, email]
    );

    res.json({ msg: "Password updated successfully" });

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
