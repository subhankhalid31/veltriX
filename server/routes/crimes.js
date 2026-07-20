const express = require('express');
const { db } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { isNonEmptyString } = require('../utils/validate');

const router = express.Router();

router.get('/', (req, res) => {
  const crimes = db.prepare(`SELECT * FROM crimes ORDER BY name ASC`).all();
  res.json(crimes);
});

router.post('/', authenticate, authorize('executive'), (req, res) => {
  const { name, category, severity } = req.body;
  if (!isNonEmptyString(name)) return res.status(400).json({ error: 'Crime name is required.' });
  const validSeverity = ['Low', 'Medium', 'High', 'Critical'];
  const sev = validSeverity.includes(severity) ? severity : 'Medium';
  const existing = db.prepare(`SELECT id FROM crimes WHERE name = ? COLLATE NOCASE`).get(name.trim());
  if (existing) return res.status(409).json({ error: 'This crime type already exists in the catalog.' });
  const info = db.prepare(`INSERT INTO crimes (name, category, severity) VALUES (?, ?, ?)`).run(name.trim(), category?.trim() || 'General', sev);
  res.status(201).json(db.prepare(`SELECT * FROM crimes WHERE id = ?`).get(info.lastInsertRowid));
});

module.exports = router;
