const express = require('express');
const { db } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('executive'));

router.get('/', (req, res) => {
  const { action, entityType, page = 1, pageSize = 25 } = req.query;
  const p = Math.max(1, parseInt(page, 10) || 1);
  const size = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 25));

  let sql = `SELECT * FROM audit_log WHERE 1=1`;
  const params = [];
  if (action) {
    sql += ` AND action = ?`;
    params.push(action);
  }
  if (entityType) {
    sql += ` AND entity_type = ?`;
    params.push(entityType);
  }

  const total = db.prepare(sql.replace('SELECT *', 'SELECT COUNT(*) AS c')).get(...params).c;
  sql += ` ORDER BY id DESC LIMIT ? OFFSET ?`;
  params.push(size, (p - 1) * size);
  const rows = db.prepare(sql).all(...params);

  res.json({
    data: rows,
    meta: { page: p, pageSize: size, total, totalPages: Math.max(1, Math.ceil(total / size)) },
  });
});

module.exports = router;
