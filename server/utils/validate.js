const CNIC_RE = /^\d{5}-\d{7}-\d{1}$/;

function isNonEmptyString(v) {
  return typeof v === 'string' && v.trim().length > 0;
}

function validatePerson({ name, age, residence, cnic }) {
  const errors = [];
  if (!isNonEmptyString(name)) errors.push('Name is required.');
  if (!Number.isInteger(Number(age)) || Number(age) < 0 || Number(age) > 130) {
    errors.push('Age must be a valid whole number between 0 and 130.');
  }
  if (!isNonEmptyString(residence)) errors.push('Residence is required.');
  if (!isNonEmptyString(cnic) || !CNIC_RE.test(cnic.trim())) {
    errors.push('CNIC must be in the format 12345-1234567-1.');
  }
  return errors;
}

module.exports = { validatePerson, isNonEmptyString, CNIC_RE };
