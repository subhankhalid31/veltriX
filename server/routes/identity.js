const express = require('express');
const { logAudit } = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { getIdentityProvider } = require('../services/identityProvider');
const { isNonEmptyString } = require('../utils/validate');

const router = express.Router();
router.use(authenticate, authorize('executive'));

router.post('/verify', async (req, res) => {
  const { cnic } = req.body;
  if (!isNonEmptyString(cnic)) return res.status(400).json({ error: 'CNIC is required.' });

  try {
    const provider = getIdentityProvider();
    const result = await provider.verifyIdentity(cnic.trim());
    logAudit(req.user, 'identity-verify', 'identity', cnic.trim(), `mode=${result.mode || process.env.IDENTITY_PROVIDER || 'local'}`);
    res.json(result);
  } catch (err) {
    res.status(501).json({ error: err.message });
  }
});

router.get('/provider', (req, res) => {
  res.json({ mode: (process.env.IDENTITY_PROVIDER || 'local').toLowerCase() });
});

module.exports = router;
