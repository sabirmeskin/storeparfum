const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');

/**
 * Normalize CLOUDINARY_URL in case it was pasted with whitespace, quotes,
 * or a leading "CLOUDINARY_URL=" prefix from the Cloudinary dashboard.
 */
function normalizeCloudinaryUrl(rawValue) {
  if (!rawValue || typeof rawValue !== 'string') return '';
  let cleaned = rawValue.trim().replace(/^['"]|['"]$/g, '').trim();
  if (/^CLOUDINARY_URL=/i.test(cleaned)) {
    cleaned = cleaned.replace(/^CLOUDINARY_URL=/i, '').trim().replace(/^['"]|['"]$/g, '').trim();
  }
  return cleaned;
}

const uploadDir = path.join(__dirname, '..', 'public', 'uploads');

function createDiskStorage() {
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }

  return multer.diskStorage({
    destination: (_req, _file, cb) => {
      cb(null, uploadDir);
    },
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.png';
      const safeExt = /\.(jpe?g|png|webp|gif)$/i.test(ext) ? ext : '.png';
      const randomHex = crypto.randomBytes(6).toString('hex');
      cb(null, `${Date.now()}-${randomHex}${safeExt}`);
    },
  });
}

let isCloudinaryEnabled = false;
let storage;

const cleanedCloudinaryUrl = normalizeCloudinaryUrl(process.env.CLOUDINARY_URL);

if (cleanedCloudinaryUrl) {
  if (!/^cloudinary:\/\//i.test(cleanedCloudinaryUrl)) {
    console.warn(
      '[Upload] CLOUDINARY_URL does not start with "cloudinary://"; falling back to local /public/uploads.'
    );
  } else {
    try {
      process.env.CLOUDINARY_URL = cleanedCloudinaryUrl;
      const cloudinary = require('cloudinary').v2;
      const { CloudinaryStorage } = require('multer-storage-cloudinary');

      // cloudinary.v2 automatically reads process.env.CLOUDINARY_URL; enforce HTTPS URLs
      cloudinary.config({ secure: true });

      storage = new CloudinaryStorage({
        cloudinary,
        params: {
          folder: 'storeparfum',
          allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
          transformation: [{ width: 1200, height: 1200, crop: 'limit', quality: 'auto' }],
        },
      });
      isCloudinaryEnabled = true;
    } catch (err) {
      console.warn(
        `[Upload] Cloudinary init failed (${err.message}); falling back to local /public/uploads.`
      );
      isCloudinaryEnabled = false;
      storage = null;
    }
  }
}

if (!storage) {
  storage = createDiskStorage();
}

function imageFileFilter(_req, file, cb) {
  if (file && /^image\/(jpeg|jpg|png|webp|gif)$/i.test(file.mimetype)) {
    return cb(null, true);
  }
  const err = new Error('Only image files (JPG, PNG, WEBP, GIF) are allowed.');
  err.code = 'INVALID_FILE_TYPE';
  return cb(err, false);
}

const upload = multer({
  storage,
  fileFilter: imageFileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB
  },
});

/**
 * Resolve the public URL of a newly uploaded image (Cloudinary URL or local /uploads/...).
 */
function getUploadedImageUrl(file) {
  if (!file) return '';
  if (isCloudinaryEnabled) {
    return file.path || file.secure_url || '';
  }
  return file.filename ? `/uploads/${file.filename}` : '';
}

module.exports = {
  upload,
  isCloudinaryEnabled,
  getUploadedImageUrl,
};
