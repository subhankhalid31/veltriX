require('dotenv').config();
require('./db'); // ensures DB + schema + seed run first
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const officerRoutes = require('./routes/officers');
const criminalRoutes = require('./routes/criminals');
const reportRoutes = require('./routes/reports');
const crimeRoutes = require('./routes/crimes');
const dashboardRoutes = require('./routes/dashboard');
const executiveRoutes = require('./routes/executives');
const auditRoutes = require('./routes/audit');
const faceRoutes = require('./routes/face');
const identityRoutes = require('./routes/identity');

const app = express();
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors());
app.use(express.json());
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use('/uploads', express.static(require('path').join(__dirname, 'uploads')));

app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'Law Enforcement System API' }));

app.use('/api/auth', authRoutes);
app.use('/api/officers', officerRoutes);
app.use('/api/criminals', criminalRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/crimes', crimeRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/executives', executiveRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/face', faceRoutes);
app.use('/api/identity', identityRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Resource not found.' });
});

// centralized error handler (catches unexpected sync/async errors)
app.use((err, req, res, next) => {
  console.error(err);
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large.' : err.message;
    return res.status(400).json({ error: msg });
  }
  if (err.message && (err.message.includes('Only image') || err.message.includes('Only image or PDF'))) {
    return res.status(400).json({ error: err.message });
  }
  if (err.code === 'SQLITE_CONSTRAINT_UNIQUE' || (err.message && err.message.includes('UNIQUE'))) {
    return res.status(409).json({ error: 'A record with these details already exists.' });
  }
  if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' || (err.message && err.message.includes('FOREIGN KEY'))) {
    return res.status(409).json({ error: 'This record is still referenced by other data and cannot be removed.' });
  }
  res.status(500).json({ error: 'An unexpected error occurred on the server.' });
});

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
  console.log(`Law Enforcement System API running on http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Set PORT to a different value or stop the other process.`);
    process.exit(1);
  }
  throw err;
});

process.on('SIGINT', () => {
  console.log('\nShutting down gracefully…');
  server.close(() => process.exit(0));
});
