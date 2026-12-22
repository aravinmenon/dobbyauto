const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');

const uploadRoot = path.resolve(env.uploadDir, 'driver-docs');
fs.mkdirSync(uploadRoot, { recursive: true });

const ALLOWED_TYPES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['application/pdf', '.pdf'],
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadRoot),
  filename: (req, file, cb) => {
    const ext = ALLOWED_TYPES.get(file.mimetype) || '.bin';
    const rand = crypto.randomBytes(12).toString('hex');
    cb(null, `${req.user.id}-${Date.now()}-${rand}${ext}`);
  },
});

const uploadDriverDoc = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_TYPES.has(file.mimetype)) {
      return cb(new Error('Only JPG, PNG, or PDF files are allowed'));
    }
    return cb(null, true);
  },
});

module.exports = { uploadDriverDoc, uploadRoot };
