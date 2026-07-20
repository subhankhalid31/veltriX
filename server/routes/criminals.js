const express = require('express');
const { db, nextCode, logAudit } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { validatePerson, isNonEmptyString } = require('../utils/validate');
const { uploadPhoto } = require('../middleware/upload');

const router = express.Router();
router.use(authenticate);

const SELECT_JOIN = `
  SELECT c.id, c.criminal_code, c.name, c.age, c.residence, c.cnic, c.status, c.notes, c.photo_path,
         CASE WHEN c.face_descriptor IS NOT NULL THEN 1 ELSE 0 END AS has_face,
         c.created_at, cr.name AS crime, cr.id AS crime_id, cr.severity
  FROM criminals c JOIN crimes cr ON cr.id = c.crime_id
`;

// List / search criminals - supports ?crime= (find suspects for a crime), ?q= (name/cnic/id), pagination
router.get('/', (req, res) => {
  const { crime, q, status, page = 1, pageSize = 25 } = req.query;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 25));

  let where = ' WHERE 1=1';
  const params = [];
  if (crime) {
    where += ' AND cr.name LIKE ?';
    params.push(`%${crime}%`);
  }
  if (q) {
    where += ' AND (c.name LIKE ? OR c.cnic LIKE ? OR c.criminal_code LIKE ?)';
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (status) {
    where += ' AND c.status = ?';
    params.push(status);
  }

  const total = db.prepare(`SELECT COUNT(*) AS c FROM criminals c JOIN crimes cr ON cr.id = c.crime_id${where}`).get(...params).c;
  const rows = db.prepare(`${SELECT_JOIN}${where} ORDER BY c.id DESC LIMIT ? OFFSET ?`).all(...params, size, (p - 1) * size);

  res.json({
    data: rows,
    meta: { page: p, pageSize: size, total, totalPages: Math.max(1, Math.ceil(total / size)) },
  });
});

router.get('/export/csv', authorize('executive'), (req, res) => {
  const rows = db.prepare(SELECT_JOIN + ' ORDER BY c.id ASC').all();
  const headers = ['criminal_code', 'name', 'cnic', 'age', 'residence', 'crime', 'status', 'created_at'];
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  rows.forEach((r) => lines.push(headers.map((h) => escape(r[h])).join(',')));
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="criminals.csv"');
  res.send(lines.join('\n'));
});

router.get('/:id', (req, res) => {
  const criminal = db.prepare(SELECT_JOIN + ' WHERE c.id = ?').get(req.params.id);
  if (!criminal) return res.status(404).json({ error: 'Criminal record not found.' });
  res.json(criminal);
});

router.post('/', authorize('executive'), (req, res) => {
  const { name, age, residence, cnic, crimeId, crimeName, status, notes } = req.body;
  const errors = validatePerson({ name, age, residence, cnic });
  if (!crimeId && !isNonEmptyString(crimeName)) errors.push('A crime must be selected or specified.');
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const existing = db.prepare(`SELECT id FROM criminals WHERE cnic = ?`).get(cnic.trim());
  if (existing) return res.status(409).json({ error: 'A criminal record with this CNIC already exists.' });

  let finalCrimeId = crimeId;
  if (!finalCrimeId) {
    const found = db.prepare(`SELECT id FROM crimes WHERE name = ? COLLATE NOCASE`).get(crimeName.trim());
    if (found) {
      finalCrimeId = found.id;
    } else {
      const inserted = db.prepare(`INSERT INTO crimes (name) VALUES (?)`).run(crimeName.trim());
      finalCrimeId = inserted.lastInsertRowid;
    }
  }

  const code = nextCode('CRX');
  const info = db.prepare(`
    INSERT INTO criminals (criminal_code, name, age, residence, cnic, crime_id, status, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(code, name.trim(), Number(age), residence.trim(), cnic.trim(), finalCrimeId, status || 'At Large', notes || null);

  logAudit(req.user, 'create', 'criminal', `${name.trim()} (${code})`);
  res.status(201).json(db.prepare(SELECT_JOIN + ' WHERE c.id = ?').get(info.lastInsertRowid));
});

router.put('/:id', authorize('executive'), (req, res) => {
  const criminal = db.prepare(`SELECT * FROM criminals WHERE id = ?`).get(req.params.id);
  if (!criminal) return res.status(404).json({ error: 'Criminal record not found.' });

  const { name, age, residence, cnic, crimeId, status, notes } = req.body;
  const errors = validatePerson({ name, age, residence, cnic });
  const validStatus = ['At Large', 'Arrested', 'In Custody', 'Released'];
  if (status && !validStatus.includes(status)) errors.push('Invalid status.');
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  const dupe = db.prepare(`SELECT id FROM criminals WHERE cnic = ? AND id != ?`).get(cnic.trim(), criminal.id);
  if (dupe) return res.status(409).json({ error: 'Another criminal record already uses this CNIC.' });

  db.prepare(`
    UPDATE criminals SET name=?, age=?, residence=?, cnic=?, crime_id=COALESCE(?, crime_id),
      status=COALESCE(?, status), notes=?, updated_at=datetime('now')
    WHERE id = ?
  `).run(name.trim(), Number(age), residence.trim(), cnic.trim(), crimeId || null, status || null, notes || null, criminal.id);

  const action = status && status !== criminal.status ? 'status-change' : 'update';
  logAudit(req.user, action, 'criminal', `${name.trim()} (${criminal.criminal_code})`, status ? `Status -> ${status}` : null);

  res.json(db.prepare(SELECT_JOIN + ' WHERE c.id = ?').get(criminal.id));
});

router.post('/:id/photo', authorize('executive'), uploadPhoto.single('photo'), (req, res) => {
  const criminal = db.prepare(`SELECT * FROM criminals WHERE id = ?`).get(req.params.id);
  if (!criminal) return res.status(404).json({ error: 'Criminal record not found.' });
  if (!req.file) return res.status(400).json({ error: 'No photo was uploaded.' });

  const photoPath = `/uploads/photos/${req.file.filename}`;
  db.prepare(`UPDATE criminals SET photo_path = ? WHERE id = ?`).run(photoPath, criminal.id);
  logAudit(req.user, 'update', 'criminal', `${criminal.name} (${criminal.criminal_code})`, 'Updated mugshot');
  res.json({ photo_path: photoPath });
});

router.delete('/:id', authorize('executive'), (req, res) => {
  const criminal = db.prepare(`SELECT * FROM criminals WHERE id = ?`).get(req.params.id);
  if (!criminal) return res.status(404).json({ error: 'Criminal record not found.' });
  db.prepare(`DELETE FROM criminals WHERE id = ?`).run(criminal.id);
  logAudit(req.user, 'delete', 'criminal', `${criminal.name} (${criminal.criminal_code})`);
  res.json({ success: true });
});

module.exports = router;
