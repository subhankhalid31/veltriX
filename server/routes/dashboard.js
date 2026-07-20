const express = require('express');
const { db } = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

router.get('/', (req, res) => {
  const totalOfficers = db.prepare(`SELECT COUNT(*) c FROM users WHERE role='officer'`).get().c;
  const totalCriminals = db.prepare(`SELECT COUNT(*) c FROM criminals`).get().c;
  const totalReports = db.prepare(`SELECT COUNT(*) c FROM reports`).get().c;
  const pending = db.prepare(`SELECT COUNT(*) c FROM reports WHERE status='Pending'`).get().c;
  const investigating = db.prepare(`SELECT COUNT(*) c FROM reports WHERE status='Under Investigation'`).get().c;
  const resolved = db.prepare(`SELECT COUNT(*) c FROM reports WHERE status='Resolved'`).get().c;
  const closed = db.prepare(`SELECT COUNT(*) c FROM reports WHERE status='Closed'`).get().c;
  const atLarge = db.prepare(`SELECT COUNT(*) c FROM criminals WHERE status='At Large'`).get().c;

  const crimeBreakdown = db.prepare(`
    SELECT cr.name AS crime, COUNT(r.id) AS count
    FROM crimes cr LEFT JOIN reports r ON r.crime_id = cr.id
    GROUP BY cr.id HAVING count > 0 ORDER BY count DESC LIMIT 8
  `).all();

  const recentReports = db.prepare(`
    SELECT r.case_id, r.applicant_name, r.status, r.created_at, cr.name AS crime
    FROM reports r JOIN crimes cr ON cr.id = r.crime_id
    ORDER BY r.id DESC LIMIT 5
  `).all();

  // Cases needing attention: open (Pending/Under Investigation) and filed more than 3 days ago
  const agingCases = db.prepare(`
    SELECT r.id, r.case_id, r.applicant_name, r.status, r.created_at,
           CAST(julianday('now') - julianday(r.created_at) AS INTEGER) AS days_open,
           cr.name AS crime, u.name AS officer_name
    FROM reports r
    JOIN crimes cr ON cr.id = r.crime_id
    LEFT JOIN users u ON u.id = r.assigned_officer_id
    WHERE r.status IN ('Pending','Under Investigation')
      AND julianday('now') - julianday(r.created_at) > 3
    ORDER BY r.created_at ASC LIMIT 8
  `).all();
  const agingCount = db.prepare(`
    SELECT COUNT(*) AS c FROM reports
    WHERE status IN ('Pending','Under Investigation') AND julianday('now') - julianday(created_at) > 3
  `).get().c;

  res.json({
    totals: { officers: totalOfficers, criminals: totalCriminals, reports: totalReports, atLarge },
    reportStatus: { pending, investigating, resolved, closed },
    crimeBreakdown,
    recentReports,
    aging: { count: agingCount, cases: agingCases },
  });
});

module.exports = router;
