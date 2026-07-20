const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'data', 'les.db');
require('fs').mkdirSync(path.join(__dirname, 'data'), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  badge_id TEXT UNIQUE NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('executive','officer')),
  name TEXT NOT NULL,
  age INTEGER NOT NULL,
  residence TEXT NOT NULL,
  cnic TEXT UNIQUE NOT NULL,
  rank TEXT,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','suspended')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS crimes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL DEFAULT 'General',
  severity TEXT NOT NULL DEFAULT 'Medium' CHECK(severity IN ('Low','Medium','High','Critical'))
);

CREATE TABLE IF NOT EXISTS criminals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  criminal_code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  age INTEGER NOT NULL,
  residence TEXT NOT NULL,
  cnic TEXT UNIQUE NOT NULL,
  crime_id INTEGER NOT NULL REFERENCES crimes(id),
  status TEXT NOT NULL DEFAULT 'At Large' CHECK(status IN ('At Large','Arrested','In Custody','Released')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id TEXT UNIQUE NOT NULL,
  crime_id INTEGER NOT NULL REFERENCES crimes(id),
  applicant_name TEXT NOT NULL,
  applicant_age INTEGER NOT NULL,
  applicant_residence TEXT NOT NULL,
  applicant_cnic TEXT NOT NULL,
  applicant_phone TEXT,
  description TEXT,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK(status IN ('Pending','Under Investigation','Resolved','Closed')),
  assigned_officer_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS case_updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  note TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS report_attachments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL,
  mime_type TEXT,
  size_bytes INTEGER,
  uploaded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_badge TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_label TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS counters (
  key TEXT PRIMARY KEY,
  value INTEGER NOT NULL
);
`);

// Lightweight migrations for columns added after initial release
function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}
ensureColumn('criminals', 'photo_path', 'TEXT');
ensureColumn('users', 'photo_path', 'TEXT');
ensureColumn('criminals', 'face_descriptor', 'TEXT');

// seed counters
const counterKeys = ['EXE', 'OFF', 'CRX', 'FIR'];
const insertCounter = db.prepare(`INSERT OR IGNORE INTO counters (key, value) VALUES (?, 0)`);
counterKeys.forEach((k) => insertCounter.run(k));

function nextCode(prefix) {
  const row = db.prepare(`UPDATE counters SET value = value + 1 WHERE key = ? RETURNING value`).get(prefix);
  const value = row.value;
  return `${prefix}-${String(value).padStart(3, '0')}`;
}

// seed default crimes
const defaultCrimes = [
  ['Theft', 'Property', 'Medium'],
  ['Burglary', 'Property', 'High'],
  ['Assault', 'Violent', 'High'],
  ['Robbery', 'Violent', 'High'],
  ['Fraud', 'White Collar', 'Medium'],
  ['Homicide', 'Violent', 'Critical'],
  ['Drug Trafficking', 'Narcotics', 'Critical'],
  ['Vandalism', 'Property', 'Low'],
  ['Kidnapping', 'Violent', 'Critical'],
  ['Cybercrime', 'White Collar', 'Medium'],
];
const insertCrime = db.prepare(`INSERT OR IGNORE INTO crimes (name, category, severity) VALUES (?, ?, ?)`);
const seedCrimes = db.transaction((rows) => rows.forEach((r) => insertCrime.run(...r)));
seedCrimes(defaultCrimes);

// seed default executive account (admin) if no users exist
const userCount = db.prepare(`SELECT COUNT(*) AS c FROM users`).get().c;
if (userCount === 0) {
  const badge = nextCode('EXE');
  const hash = bcrypt.hashSync('Admin@123', 10);
  db.prepare(`
    INSERT INTO users (badge_id, role, name, age, residence, cnic, rank, password_hash)
    VALUES (?, 'executive', ?, ?, ?, ?, ?, ?)
  `).run(badge, 'System Administrator', 40, 'Headquarters', '00000-0000000-0', 'Chief', hash);
  console.log(`Seeded default executive login -> CNIC: 00000-0000000-0 | Password: Admin@123 | Badge: ${badge}`);
}

function logAudit(actor, action, entityType, entityLabel, details) {
  db.prepare(`
    INSERT INTO audit_log (actor_id, actor_name, actor_badge, action, entity_type, entity_label, details)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    actor?.id || null,
    actor?.name || 'System',
    actor?.badgeId || null,
    action,
    entityType,
    entityLabel || null,
    details || null
  );
}

module.exports = { db, nextCode, logAudit };
