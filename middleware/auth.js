const crypto = require('crypto');

/**
 * Constant-time comparison against process.env.ADMIN_PASSWORD using SHA-256 digests
 * so passwords of arbitrary length are compared safely without leaking length.
 */
function verifyAdminPassword(input) {
  const configured = process.env.ADMIN_PASSWORD;
  if (!configured || typeof configured !== 'string' || configured.length === 0) {
    return false;
  }
  if (typeof input !== 'string' || input.length === 0) {
    return false;
  }

  const expectedHash = crypto.createHash('sha256').update(configured, 'utf8').digest();
  const actualHash = crypto.createHash('sha256').update(input, 'utf8').digest();
  return crypto.timingSafeEqual(expectedHash, actualHash);
}

/**
 * Guard all /admin routes and admin mutations.
 */
function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin === true) {
    return next();
  }

  const acceptsJson =
    req.xhr ||
    (req.headers.accept && req.headers.accept.includes('application/json'));

  if (acceptsJson) {
    return res.status(401).json({ ok: false, error: 'Unauthorized' });
  }

  return res.redirect('/admin/login');
}

module.exports = {
  verifyAdminPassword,
  requireAdmin,
};
