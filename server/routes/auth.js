const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../db');
const { JWT_SECRET, authenticate } = require('../middleware/auth');
const { isNonEmptyString } = require('../utils/validate');

const router = express.Router();

router.post('/login', (req, res) => {
  const { cnic, password } = req.body;
  if (!isNonEmptyString(cnic) || !isNonEmptyString(password)) {
    return res.status(400).json({ error: 'CNIC and password are required.' });
  }

  const user = db.prepare(`SELECT * FROM users WHERE cnic = ?`).get(cnic.trim());
  if (!user) {
    return res.status(401).json({ error: 'Invalid CNIC or password.' });
  }
  if (user.status === 'suspended') {
    return res.status(403).json({ error: 'This account has been suspended. Contact an administrator.' });
  }
  const ok = bcrypt.compareSync(password, user.password_hash);
  if (!ok) {
    return res.status(401).json({ error: 'Invalid CNIC or password.' });
  }

  const token = jwt.sign(
    { id: user.id, role: user.role, name: user.name, badgeId: user.badge_id },
    JWT_SECRET,
    { expiresIn: '12h' }
  );

  res.json({
    token,
    user: {
      id: user.id,
      badgeId: user.badge_id,
      role: user.role,
      name: user.name,
      rank: user.rank,
      cnic: user.cnic,
    },
  });
});

router.get('/me', authenticate, (req, res) => {
  const user = db.prepare(`SELECT id, badge_id, role, name, age, residence, cnic, rank, status FROM users WHERE id = ?`).get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found.' });
  res.json(user);
});

module.exports = router;
