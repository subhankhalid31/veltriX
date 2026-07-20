const express = require('express');
const { db, logAudit } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('executive'));

function isValidDescriptor(d) {
  return Array.isArray(d) && d.length === 128 && d.every((n) => typeof n === 'number' && Number.isFinite(n));
}

function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function confidenceLabel(distance) {
  if (distance < 0.4) return { label: 'Strong candidate', score: Math.round((1 - distance / 0.6) * 100) };
  if (distance < 0.5) return { label: 'Likely candidate', score: Math.round((1 - distance / 0.6) * 100) };
  return { label: 'Weak candidate', score: Math.round((1 - distance / 0.6) * 100) };
}

// Register / update a criminal's face descriptor (computed client-side from their photo)
router.post('/criminals/:id/descriptor', (req, res) => {
  const criminal = db.prepare(`SELECT * FROM criminals WHERE id = ?`).get(req.params.id);
  if (!criminal) return res.status(404).json({ error: 'Criminal record not found.' });

  const { descriptor } = req.body;
  if (!isValidDescriptor(descriptor)) {
    return res.status(400).json({ error: 'A valid 128-dimension face descriptor is required. Make sure a face was detected in the photo.' });
  }

  db.prepare(`UPDATE criminals SET face_descriptor = ? WHERE id = ?`).run(JSON.stringify(descriptor), criminal.id);
  logAudit(req.user, 'face-register', 'criminal', `${criminal.name} (${criminal.criminal_code})`, 'Registered face descriptor for AI matching');
  res.json({ success: true });
});

router.delete('/criminals/:id/descriptor', (req, res) => {
  const criminal = db.prepare(`SELECT * FROM criminals WHERE id = ?`).get(req.params.id);
  if (!criminal) return res.status(404).json({ error: 'Criminal record not found.' });
  db.prepare(`UPDATE criminals SET face_descriptor = NULL WHERE id = ?`).run(criminal.id);
  logAudit(req.user, 'face-unregister', 'criminal', `${criminal.name} (${criminal.criminal_code})`);
  res.json({ success: true });
});

// Search: given a probe descriptor (extracted client-side from an uploaded / CCTV / video-frame image),
// return ranked candidate matches from the criminal registry. This NEVER asserts a positive identification —
// it returns a ranked candidate list for human review, which is the responsible way to use this technology.
router.post('/search', (req, res) => {
  const { descriptor, threshold, sourceLabel } = req.body;
  if (!isValidDescriptor(descriptor)) {
    return res.status(400).json({ error: 'A valid 128-dimension face descriptor is required. Make sure a face was detected in the image.' });
  }
  const maxDistance = typeof threshold === 'number' && threshold > 0 && threshold <= 1 ? threshold : 0.55;

  const rows = db.prepare(`
    SELECT c.id, c.criminal_code, c.name, c.age, c.residence, c.status, c.photo_path, c.face_descriptor,
           cr.name AS crime
    FROM criminals c JOIN crimes cr ON cr.id = c.crime_id
    WHERE c.face_descriptor IS NOT NULL
  `).all();

  const candidates = [];
  for (const row of rows) {
    let stored;
    try {
      stored = JSON.parse(row.face_descriptor);
    } catch {
      continue;
    }
    if (!isValidDescriptor(stored)) continue;
    const distance = euclideanDistance(descriptor, stored);
    if (distance <= maxDistance) {
      const conf = confidenceLabel(distance);
      candidates.push({
        id: row.id,
        criminal_code: row.criminal_code,
        name: row.name,
        age: row.age,
        residence: row.residence,
        status: row.status,
        photo_path: row.photo_path,
        crime: row.crime,
        distance: Number(distance.toFixed(4)),
        confidence: conf.label,
        confidenceScore: Math.max(0, Math.min(100, conf.score)),
      });
    }
  }

  candidates.sort((a, b) => a.distance - b.distance);
  const top = candidates.slice(0, 10);

  logAudit(
    req.user,
    'face-search',
    'face-search',
    sourceLabel || 'Uploaded image',
    top.length > 0
      ? `${top.length} candidate(s) returned; top match ${top[0].name} (${top[0].criminal_code}) at distance ${top[0].distance}`
      : 'No candidates matched within threshold'
  );

  res.json({
    candidates: top,
    totalRegisteredFaces: rows.length,
    threshold: maxDistance,
  });
});

module.exports = router;
