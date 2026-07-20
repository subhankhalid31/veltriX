/**
 * Identity Provider abstraction
 * ==============================
 * This module exists so the *rest of the application* never talks to a
 * specific identity-verification backend directly. It always calls
 * `getIdentityProvider().verifyIdentity(cnic)`.
 *
 * Today, in "local" mode, that just checks CNICs already present in this
 * system's own database (officers, criminals, applicants) and returns a
 * clearly-labeled DEMO result — it is NOT a real national identity check.
 *
 * When a government customer signs an agreement with NADRA (or any other
 * national ID registry), a developer only needs to:
 *   1. Implement `NadraIdentityProvider.verifyIdentity()` below using the
 *      real NADRA Verisys/biometric API contract they were given.
 *   2. Set IDENTITY_PROVIDER=nadra and the NADRA_* variables in .env.
 * No other file in this codebase needs to change — every route that needs
 * identity verification already calls through this abstraction.
 */

const { db } = require('../db');

class LocalIdentityProvider {
  async verifyIdentity(cnic) {
    const person =
      db.prepare(`SELECT name, 'officer' AS source FROM users WHERE cnic = ? AND role='officer'`).get(cnic) ||
      db.prepare(`SELECT name, 'executive' AS source FROM users WHERE cnic = ? AND role='executive'`).get(cnic) ||
      db.prepare(`SELECT name, 'criminal_record' AS source FROM criminals WHERE cnic = ?`).get(cnic) ||
      db.prepare(`SELECT applicant_name AS name, 'case_applicant' AS source FROM reports WHERE applicant_cnic = ? LIMIT 1`).get(cnic);

    return {
      mode: 'local-demo',
      verified: false, // local mode can never assert a real national verification
      cnic,
      matchedRecord: person || null,
      message: person
        ? `A record with this CNIC exists in this system's own database (${person.source}), but this is NOT a verified national identity check.`
        : 'No record with this CNIC exists in this system. This is NOT a verified national identity check.',
    };
  }
}

class NadraIdentityProvider {
  constructor() {
    this.apiUrl = process.env.NADRA_API_URL;
    this.apiKey = process.env.NADRA_API_KEY;
  }

  async verifyIdentity(cnic) {
    if (!this.apiUrl || !this.apiKey) {
      throw new Error(
        'NADRA integration is not configured. Set NADRA_API_URL and NADRA_API_KEY in the environment, ' +
        'and implement the request/response mapping in server/services/identityProvider.js to match the ' +
        'NADRA API contract provided under your agency agreement.'
      );
    }
    // -----------------------------------------------------------------
    // INTEGRATION POINT: replace this with the real NADRA API call.
    // The request/response shape below is a placeholder — NADRA's actual
    // Verisys / biometric verification API contract will differ and must
    // be implemented per the technical spec provided in your agreement.
    // -----------------------------------------------------------------
    throw new Error('NadraIdentityProvider.verifyIdentity() is a stub. Implement the real API call here.');
  }
}

function getIdentityProvider() {
  const mode = (process.env.IDENTITY_PROVIDER || 'local').toLowerCase();
  if (mode === 'nadra') return new NadraIdentityProvider();
  return new LocalIdentityProvider();
}

module.exports = { getIdentityProvider, LocalIdentityProvider, NadraIdentityProvider };
