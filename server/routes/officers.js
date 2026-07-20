const express = require('express');
const bcrypt = require('bcryptjs');
const { db, nextCode, logAudit } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { validatePerson, isNonEmptyString } = require('../utils/validate');
const { uploadPhoto } = require('../middleware/upload');

const router = express.Router();
router.use(authenticate);

// List officers, with optional search + pagination
router.get('/', (req, res) => {
  const { q, status, page = 1, pageSize = 25 } = req.query;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 25));

  let sql = `SELECT id, badge_id, role, name, age, residence, cnic, rank, status, photo_path, created_at FROM users WHERE role = 'officer'`;
  const params = [];
  if (q) {
    sql += ` AND (name LIKE ? OR cnic LIKE ? OR badge_id LIKE ?)`;
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (status) {
    sql += ` AND status = ?`;
    params.push(status);
  }

  const total = db.prepare(sql.replace('SELECT id, badge_id, role, name, age, residence, cnic, rank, status, photo_path, created_at', 'SELECT COUNT(*) AS c')).get(...params).c;
  sql += ` ORDER BY id DESC LIMIT ? OFFSET ?`;
  params.push(size, (p - 1) * size);
  const officers = db.prepare(sql).all(...params);

  const caseCountStmt = db.prepare(
    `SELECT COUNT(*) AS c FROM reports WHERE assigned_officer_id = ? AND status NOT IN ('Resolved','Closed')`
  );
  const withCounts = officers.map((o) => ({ ...o, activeCases: caseCountStmt.get(o.id).c }));

  res.json({
    data: withCounts,
    meta: { page: p, pageSize: size, total, totalPages: Math.max(1, Math.ceil(total / size)) },
  });
});

router.get('/export/csv', authorize('executive'), (req, res) => {
  const officers = db.prepare(`SELECT badge_id, name, cnic, age, residence, status, created_at FROM users WHERE role='officer' ORDER BY id ASC`).all();
  const headers = ['badge_id', 'name', 'cnic', 'age', 'residence', 'status', 'created_at'];
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  officers.forEach((o) => lines.push(headers.map((h) => escape(o[h])).join(',')));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="officers.csv"');
  res.send(lines.join('\n'));
});

router.get('/:id', (req, res) => {
  const officer = db.prepare(`SELECT id, badge_id, role, name, age, residence, cnic, rank, status, photo_path, created_at FROM users WHERE id = ? AND role='officer'`).get(req.params.id);
  if (!officer) return res.status(404).json({ error: 'Officer not found.' });
  const cases = db.prepare(`SELECT id, case_id, status, created_at FROM reports WHERE assigned_officer_id = ? ORDER BY id DESC`).all(officer.id);
  res.json({ ...officer, cases });
});

router.post('/', authorize('executive'), (req, res) => {
  const { name, age, residence, cnic, password } = req.body;
  const errors = validatePerson({ name, age, residence, cnic });
  if (!isNonEmptyString(password) || password.length < 6) {
    errors.push('Password must be at least 6 characters.');
  }
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const existing = db.prepare(`SELECT id FROM users WHERE cnic = ?`).get(cnic.trim());
  if (existing) return res.status(409).json({ error: 'An officer with this CNIC already exists.' });

  const badge = nextCode('OFF');
  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare(`
    INSERT INTO users (badge_id, role, name, age, residence, cnic, password_hash)
    VALUES (?, 'officer', ?, ?, ?, ?, ?)
  `).run(badge, name.trim(), Number(age), residence.trim(), cnic.trim(), hash);

  const officer = db.prepare(`SELECT id, badge_id, role, name, age, residence, cnic, status, created_at FROM users WHERE id = ?`).get(info.lastInsertRowid);
  logAudit(req.user, 'create', 'officer', `${officer.name} (${officer.badge_id})`);
  res.status(201).json(officer);
});

router.put('/:id', authorize('executive'), (req, res) => {
  const officer = db.prepare(`SELECT * FROM users WHERE id = ? AND role='officer'`).get(req.params.id);
  if (!officer) return res.status(404).json({ error: 'Officer not found.' });

  const { name, age, residence, cnic, status } = req.body;
  const errors = validatePerson({ name, age, residence, cnic });
  if (status && !['active', 'suspended'].includes(status)) errors.push('Invalid status.');
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const dupe = db.prepare(`SELECT id FROM users WHERE cnic = ? AND id != ?`).get(cnic.trim(), officer.id);
  if (dupe) return res.status(409).json({ error: 'Another user already uses this CNIC.' });

  db.prepare(`
    UPDATE users SET name=?, age=?, residence=?, cnic=?, status=COALESCE(?, status) WHERE id = ?
  `).run(name.trim(), Number(age), residence.trim(), cnic.trim(), status || null, officer.id);

  if (status && status !== officer.status) {
    logAudit(req.user, status === 'suspended' ? 'suspend' : 'reinstate', 'officer', `${name} (${officer.badge_id})`);
  } else {
    logAudit(req.user, 'update', 'officer', `${name} (${officer.badge_id})`);
  }

  const updated = db.prepare(`SELECT id, badge_id, role, name, age, residence, cnic, status, photo_path FROM users WHERE id = ?`).get(officer.id);
  res.json(updated);
});

router.post('/:id/photo', authorize('executive'), uploadPhoto.single('photo'), (req, res) => {
  const officer = db.prepare(`SELECT * FROM users WHERE id = ? AND role='officer'`).get(req.params.id);
  if (!officer) return res.status(404).json({ error: 'Officer not found.' });
  if (!req.file) return res.status(400).json({ error: 'No photo was uploaded.' });

  const photoPath = `/uploads/photos/${req.file.filename}`;
  db.prepare(`UPDATE users SET photo_path = ? WHERE id = ?`).run(photoPath, officer.id);
  logAudit(req.user, 'update', 'officer', `${officer.name} (${officer.badge_id})`, 'Updated photo');
  res.json({ photo_path: photoPath });
});

router.delete('/:id', authorize('executive'), (req, res) => {
  const officer = db.prepare(`SELECT * FROM users WHERE id = ? AND role='officer'`).get(req.params.id);
  if (!officer) return res.status(404).json({ error: 'Officer not found.' });

  const activeCases = db.prepare(`SELECT COUNT(*) AS c FROM reports WHERE assigned_officer_id = ? AND status NOT IN ('Resolved','Closed')`).get(officer.id).c;
  if (activeCases > 0) {
    return res.status(409).json({ error: `Cannot remove this officer while ${activeCases} active case(s) are assigned. Reassign them first.` });
  }
  db.prepare(`DELETE FROM users WHERE id = ?`).run(officer.id);
  logAudit(req.user, 'delete', 'officer', `${officer.name} (${officer.badge_id})`);
  res.json({ success: true });
});

module.exports = router;
