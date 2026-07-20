const express = require('express');
const bcrypt = require('bcryptjs');
const { db, nextCode, logAudit } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { validatePerson, isNonEmptyString } = require('../utils/validate');

const router = express.Router();
router.use(authenticate, authorize('executive'));

router.get('/', (req, res) => {
  const executives = db.prepare(`SELECT id, badge_id, role, name, age, residence, cnic, rank, status, created_at FROM users WHERE role = 'executive' ORDER BY id ASC`).all();
  res.json(executives);
});

router.post('/', (req, res) => {
  const { name, age, residence, cnic, rank, password } = req.body;
  const errors = validatePerson({ name, age, residence, cnic });
  if (!isNonEmptyString(rank)) errors.push('Rank is required.');
  if (!isNonEmptyString(password) || password.length < 6) errors.push('Password must be at least 6 characters.');
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const existing = db.prepare(`SELECT id FROM users WHERE cnic = ?`).get(cnic.trim());
  if (existing) return res.status(409).json({ error: 'A user with this CNIC already exists.' });

  const badge = nextCode('EXE');
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`
    INSERT INTO users (badge_id, role, name, age, residence, cnic, rank, password_hash)
    VALUES (?, 'executive', ?, ?, ?, ?, ?, ?)
  `).run(badge, name.trim(), Number(age), residence.trim(), cnic.trim(), rank.trim(), hash);

  logAudit(req.user, 'create', 'executive', `${name.trim()} (${badge})`);
  res.status(201).json(db.prepare(`SELECT id, badge_id, role, name, age, residence, cnic, rank, status FROM users WHERE id = ?`).get(info.lastInsertRowid));
});

router.delete('/:id', (req, res) => {
  if (Number(req.params.id) === req.user.id) {
    return res.status(400).json({ error: 'You cannot remove your own account while logged in.' });
  }
  const exec = db.prepare(`SELECT * FROM users WHERE id = ? AND role='executive'`).get(req.params.id);
  if (!exec) return res.status(404).json({ error: 'Executive not found.' });
  const remaining = db.prepare(`SELECT COUNT(*) c FROM users WHERE role='executive'`).get().c;
  if (remaining <= 1) return res.status(400).json({ error: 'At least one executive account must remain.' });
  db.prepare(`DELETE FROM users WHERE id = ?`).run(exec.id);
  logAudit(req.user, 'delete', 'executive', `${exec.name} (${exec.badge_id})`);
  res.json({ success: true });
});

module.exports = router;
