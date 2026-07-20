const express = require('express');
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const { db, nextCode, logAudit } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { validatePerson, isNonEmptyString } = require('../utils/validate');
const { uploadEvidence, UPLOAD_ROOT } = require('../middleware/upload');

const router = express.Router();

const SELECT_JOIN = `
  SELECT r.id, r.case_id, r.applicant_name, r.applicant_age, r.applicant_residence, r.applicant_cnic,
         r.applicant_phone, r.description, r.location, r.status, r.created_at, r.updated_at,
         cr.name AS crime, cr.id AS crime_id, cr.severity,
         u.id AS officer_id, u.name AS officer_name, u.badge_id AS officer_badge
  FROM reports r
  JOIN crimes cr ON cr.id = r.crime_id
  LEFT JOIN users u ON u.id = r.assigned_officer_id
`;

function drawFIR(doc, report) {
  doc.font('Helvetica-Bold').fontSize(18).text('CASE REGISTRY', { align: 'center' });
  doc.font('Helvetica').fontSize(10).fillColor('#555').text('Official First Information Report', { align: 'center' });
  doc.moveDown(1.2);
  doc.strokeColor('#b08d4f').lineWidth(1.5).moveTo(50, doc.y).lineTo(545, doc.y).stroke();
  doc.moveDown(0.8);

  doc.fillColor('#000').font('Helvetica-Bold').fontSize(13).text(`Case ID: ${report.case_id}`);
  doc.font('Helvetica').fontSize(10).fillColor('#444')
    .text(`Filed: ${report.created_at}   |   Status: ${report.status}   |   Crime: ${report.crime} (${report.severity})`);
  doc.moveDown(1);

  const row = (label, value) => {
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#666').text(label.toUpperCase());
    doc.font('Helvetica').fontSize(11).fillColor('#000').text(value || '—');
    doc.moveDown(0.6);
  };

  doc.font('Helvetica-Bold').fontSize(11).fillColor('#b08d4f').text('COMPLAINANT DETAILS');
  doc.moveDown(0.3);
  row('Full Name', report.applicant_name);
  row('Age', String(report.applicant_age));
  row('CNIC', report.applicant_cnic);
  row('Phone', report.applicant_phone);
  row('Residence', report.applicant_residence);

  doc.moveDown(0.4);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#b08d4f').text('INCIDENT DETAILS');
  doc.moveDown(0.3);
  row('Location', report.location);
  row('Description', report.description);

  doc.moveDown(0.4);
  doc.font('Helvetica-Bold').fontSize(11).fillColor('#b08d4f').text('CASE HANDLING');
  doc.moveDown(0.3);
  row('Assigned Officer', report.officer_name ? `${report.officer_name} (${report.officer_badge})` : 'Unassigned');
  row('Last Updated', report.updated_at);

  doc.moveDown(1.5);
  doc.strokeColor('#ccc').lineWidth(0.5).moveTo(50, doc.y).lineTo(545, doc.y).stroke();
  doc.moveDown(0.5);
  doc.font('Helvetica-Oblique').fontSize(8).fillColor('#888')
    .text('This document was generated electronically by the Case Registry system and reflects the case record at the time of generation.', { align: 'center' });
}

// PUBLIC: file a new report (no login needed - matches a citizen filing an FIR at the counter)
router.post('/', (req, res) => {
  const { applicantName, applicantAge, applicantResidence, applicantCnic, applicantPhone, crimeName, crimeId, description, location } = req.body;
  const errors = validatePerson({ name: applicantName, age: applicantAge, residence: applicantResidence, cnic: applicantCnic });
  if (!crimeId && !isNonEmptyString(crimeName)) errors.push('Please specify the type of crime being reported.');
  if (errors.length) return res.status(400).json({ error: errors.join(' ') });

  let finalCrimeId = crimeId;
  if (!finalCrimeId) {
    const found = db.prepare(`SELECT id FROM crimes WHERE name = ? COLLATE NOCASE`).get(crimeName.trim());
    finalCrimeId = found ? found.id : db.prepare(`INSERT INTO crimes (name) VALUES (?)`).run(crimeName.trim()).lastInsertRowid;
  }

  const recentDupe = db.prepare(`
    SELECT id FROM reports
    WHERE applicant_cnic = ? AND crime_id = ? AND datetime(created_at) >= datetime('now', '-5 minutes')
  `).get(applicantCnic.trim(), finalCrimeId);
  if (recentDupe) {
    return res.status(409).json({ error: 'A similar report was just submitted. Please wait a few minutes before resubmitting.' });
  }

  const caseId = nextCode('FIR');
  const info = db.prepare(`
    INSERT INTO reports (case_id, crime_id, applicant_name, applicant_age, applicant_residence, applicant_cnic, applicant_phone, description, location)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(caseId, finalCrimeId, applicantName.trim(), Number(applicantAge), applicantResidence.trim(), applicantCnic.trim(), applicantPhone?.trim() || null, description?.trim() || null, location?.trim() || null);

  logAudit(null, 'create', 'report', caseId, `Filed by public: ${applicantName.trim()}`);
  res.status(201).json(db.prepare(SELECT_JOIN + ' WHERE r.id = ?').get(info.lastInsertRowid));
});

// PUBLIC: track a case by case ID + CNIC
router.get('/track', (req, res) => {
  const { caseId, cnic } = req.query;
  if (!isNonEmptyString(caseId) || !isNonEmptyString(cnic)) {
    return res.status(400).json({ error: 'Case ID and CNIC are required to track a report.' });
  }
  const report = db.prepare(SELECT_JOIN + ' WHERE r.case_id = ? AND r.applicant_cnic = ?').get(caseId.trim(), cnic.trim());
  if (!report) return res.status(404).json({ error: 'No matching case found. Check your Case ID and CNIC.' });
  res.json(report);
});

// PUBLIC: download the FIR PDF for a case you filed (verified by Case ID + CNIC)
router.get('/track/pdf', (req, res) => {
  const { caseId, cnic } = req.query;
  if (!isNonEmptyString(caseId) || !isNonEmptyString(cnic)) {
    return res.status(400).json({ error: 'Case ID and CNIC are required.' });
  }
  const report = db.prepare(SELECT_JOIN + ' WHERE r.case_id = ? AND r.applicant_cnic = ?').get(caseId.trim(), cnic.trim());
  if (!report) return res.status(404).json({ error: 'No matching case found.' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${report.case_id}.pdf"`);
  const doc = new PDFDocument({ margin: 50 });
  doc.pipe(res);
  drawFIR(doc, report);
  doc.end();
});

// From here on, authentication required
router.use(authenticate);

router.get('/', (req, res) => {
  const { status, q, mine, page = 1, pageSize = 25 } = req.query;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 25));

  let where = ' WHERE 1=1';
  const params = [];
  if (status) {
    where += ' AND r.status = ?';
    params.push(status);
  }
  if (q) {
    where += ' AND (r.applicant_name LIKE ? OR r.applicant_cnic LIKE ? OR r.case_id LIKE ?)';
    const like = `%${q}%`;
    params.push(like, like, like);
  }
  if (mine === 'true' && req.user.role === 'officer') {
    where += ' AND r.assigned_officer_id = ?';
    params.push(req.user.id);
  }

  const total = db.prepare(`SELECT COUNT(*) AS c FROM reports r${where}`).get(...params).c;
  const rows = db.prepare(`${SELECT_JOIN}${where} ORDER BY r.id DESC LIMIT ? OFFSET ?`).all(...params, size, (p - 1) * size);

  res.json({
    data: rows,
    meta: { page: p, pageSize: size, total, totalPages: Math.max(1, Math.ceil(total / size)) },
  });
});

// Executive-only CSV export (register before '/:id' so it isn't swallowed by the numeric id route)
router.get('/export/csv', authorize('executive'), (req, res) => {
  const rows = db.prepare(SELECT_JOIN + ' ORDER BY r.id DESC').all();
  const headers = ['case_id', 'applicant_name', 'applicant_cnic', 'crime', 'status', 'officer_name', 'created_at'];
  const escape = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [headers.join(',')];
  rows.forEach((r) => {
    lines.push(headers.map((h) => escape(r[h])).join(','));
  });
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="cases.csv"');
  res.send(lines.join('\n'));
});

router.get('/:id', (req, res) => {
  const report = db.prepare(SELECT_JOIN + ' WHERE r.id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Case not found.' });
  const updates = db.prepare(`
    SELECT cu.id, cu.note, cu.created_at, u.name AS author_name, u.badge_id AS author_badge
    FROM case_updates cu LEFT JOIN users u ON u.id = cu.author_id
    WHERE cu.report_id = ? ORDER BY cu.id DESC
  `).all(report.id);
  const attachments = db.prepare(`
    SELECT ea.id, ea.filename, ea.original_name, ea.mime_type, ea.size_bytes, ea.created_at, u.name AS uploaded_by_name
    FROM report_attachments ea LEFT JOIN users u ON u.id = ea.uploaded_by
    WHERE ea.report_id = ? ORDER BY ea.id DESC
  `).all(report.id);
  res.json({ ...report, updates, attachments });
});

// Download the official FIR PDF for a case (staff)
router.get('/:id/pdf', (req, res) => {
  const report = db.prepare(SELECT_JOIN + ' WHERE r.id = ?').get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Case not found.' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${report.case_id}.pdf"`);
  const doc = new PDFDocument({ margin: 50 });
  doc.pipe(res);
  drawFIR(doc, report);
  doc.end();
});

// Assign / reassign an officer to a case (executive only)
router.patch('/:id/assign', authorize('executive'), (req, res) => {
  const report = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Case not found.' });
  const { officerId } = req.body;
  if (!officerId) return res.status(400).json({ error: 'An officer must be selected.' });
  const officer = db.prepare(`SELECT * FROM users WHERE id = ? AND role='officer'`).get(officerId);
  if (!officer) return res.status(404).json({ error: 'Officer not found.' });
  if (officer.status === 'suspended') return res.status(400).json({ error: 'Cannot assign a suspended officer.' });

  db.prepare(`UPDATE reports SET assigned_officer_id = ?, status = CASE WHEN status='Pending' THEN 'Under Investigation' ELSE status END, updated_at=datetime('now') WHERE id = ?`).run(officerId, report.id);
  db.prepare(`INSERT INTO case_updates (report_id, author_id, note) VALUES (?, ?, ?)`).run(report.id, req.user.id, `Case assigned to Officer ${officer.name} (${officer.badge_id}).`);
  logAudit(req.user, 'assign', 'report', report.case_id, `Assigned to ${officer.name} (${officer.badge_id})`);

  res.json(db.prepare(SELECT_JOIN + ' WHERE r.id = ?').get(report.id));
});

// Update case status (executive, or the officer assigned to it)
router.patch('/:id/status', (req, res) => {
  const report = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Case not found.' });

  const isOwner = req.user.role === 'officer' && report.assigned_officer_id === req.user.id;
  if (req.user.role !== 'executive' && !isOwner) {
    return res.status(403).json({ error: 'Only the assigned officer or an executive can update this case.' });
  }

  const { status, note } = req.body;
  const validStatus = ['Pending', 'Under Investigation', 'Resolved', 'Closed'];
  if (!validStatus.includes(status)) return res.status(400).json({ error: 'Invalid status value.' });

  db.prepare(`UPDATE reports SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(status, report.id);
  const noteText = note?.trim() || `Status changed to "${status}".`;
  db.prepare(`INSERT INTO case_updates (report_id, author_id, note) VALUES (?, ?, ?)`).run(report.id, req.user.id, noteText);
  logAudit(req.user, 'status-change', 'report', report.case_id, `Status -> ${status}`);

  res.json(db.prepare(SELECT_JOIN + ' WHERE r.id = ?').get(report.id));
});

function canManageReport(req, report) {
  return req.user.role === 'executive' || (req.user.role === 'officer' && report.assigned_officer_id === req.user.id);
}

// Upload evidence to a case (executive, or the assigned officer)
router.post('/:id/evidence', uploadEvidence.single('file'), (req, res) => {
  const report = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Case not found.' });
  if (!canManageReport(req, report)) return res.status(403).json({ error: 'Only the assigned officer or an executive can attach evidence.' });
  if (!req.file) return res.status(400).json({ error: 'No file was uploaded.' });

  const info = db.prepare(`
    INSERT INTO report_attachments (report_id, filename, original_name, mime_type, size_bytes, uploaded_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(report.id, req.file.filename, req.file.originalname, req.file.mimetype, req.file.size, req.user.id);

  db.prepare(`INSERT INTO case_updates (report_id, author_id, note) VALUES (?, ?, ?)`).run(report.id, req.user.id, `Evidence attached: ${req.file.originalname}`);
  logAudit(req.user, 'upload-evidence', 'report', report.case_id, req.file.originalname);

  res.status(201).json(db.prepare(`SELECT * FROM report_attachments WHERE id = ?`).get(info.lastInsertRowid));
});

router.delete('/:id/evidence/:evidenceId', (req, res) => {
  const report = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Case not found.' });
  if (!canManageReport(req, report)) return res.status(403).json({ error: 'Only the assigned officer or an executive can remove evidence.' });

  const attachment = db.prepare(`SELECT * FROM report_attachments WHERE id = ? AND report_id = ?`).get(req.params.evidenceId, report.id);
  if (!attachment) return res.status(404).json({ error: 'Attachment not found.' });

  db.prepare(`DELETE FROM report_attachments WHERE id = ?`).run(attachment.id);
  const filePath = path.join(UPLOAD_ROOT, 'evidence', attachment.filename);
  fs.unlink(filePath, () => {});
  logAudit(req.user, 'delete-evidence', 'report', report.case_id, attachment.original_name);

  res.json({ success: true });
});

router.delete('/:id', authorize('executive'), (req, res) => {
  const report = db.prepare(`SELECT * FROM reports WHERE id = ?`).get(req.params.id);
  if (!report) return res.status(404).json({ error: 'Case not found.' });
  db.prepare(`DELETE FROM reports WHERE id = ?`).run(report.id);
  logAudit(req.user, 'delete', 'report', report.case_id);
  res.json({ success: true });
});

module.exports = router;
