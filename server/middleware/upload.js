const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(path.join(UPLOAD_ROOT, 'photos'), { recursive: true });
fs.mkdirSync(path.join(UPLOAD_ROOT, 'evidence'), { recursive: true });

function makeStorage(subdir) {
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, path.join(UPLOAD_ROOT, subdir)),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).slice(0, 10);
      const random = crypto.randomBytes(10).toString('hex');
      cb(null, `${Date.now()}-${random}${ext}`);
    },
  });
}

const imageFilter = (req, file, cb) => {
  if (!file.mimetype.startsWith('image/')) {
    return cb(new Error('Only image files are allowed.'));
  }
  cb(null, true);
};

const evidenceFilter = (req, file, cb) => {
  const allowed = ['image/', 'application/pdf'];
  if (!allowed.some((a) => file.mimetype.startsWith(a))) {
    return cb(new Error('Only image or PDF files are allowed as evidence.'));
  }
  cb(null, true);
};

const uploadPhoto = multer({
  storage: makeStorage('photos'),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: imageFilter,
});

const uploadEvidence = multer({
  storage: makeStorage('evidence'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: evidenceFilter,
});

module.exports = { uploadPhoto, uploadEvidence, UPLOAD_ROOT };
