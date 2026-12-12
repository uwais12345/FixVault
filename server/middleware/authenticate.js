const jwt = require('jsonwebtoken');

function unauthorized(res) {
  return res.status(401).json({
    success: false,
    message: 'Authentication required.',
  });
}

function authenticate(req, res, next) {
  const authorization = req.get('Authorization');
  const match = authorization?.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    return unauthorized(res);
  }

  if (!process.env.JWT_SECRET) {
    return next(new Error('JWT_SECRET is not configured.'));
  }

  try {
    const payload = jwt.verify(match[1], process.env.JWT_SECRET);
    if (!payload.sub || typeof payload.sub !== 'string') {
      return unauthorized(res);
    }

    req.auth = { userId: payload.sub };
    return next();
  } catch {
    return unauthorized(res);
  }
}

module.exports = authenticate;
