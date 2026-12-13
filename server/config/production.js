const { rateLimit } = require('express-rate-limit');

const KNOWN_WEAK_SECRETS = new Set([
  'replace_with_a_long_random_secret',
  'secret',
  'jwt_secret',
  'changeme',
  'dev-secret',
  'test-secret',
  'default',
  'password',
  '12345678',
]);

const MONGODB_PLACEHOLDERS = [
  'your_mongodb_atlas_connection_string',
  '<username>',
  '<password>',
  '<cluster-url>',
];

/**
 * Validates required production environment variables without exposing secret values.
 */
function validateProductionConfig(env = process.env) {
  const mongoUri = typeof env.MONGODB_URI === 'string' ? env.MONGODB_URI.trim() : '';
  const hasMongoScheme = mongoUri.startsWith('mongodb://') || mongoUri.startsWith('mongodb+srv://');
  const hasMongoPlaceholder = MONGODB_PLACEHOLDERS.some((token) => mongoUri.includes(token));

  if (!mongoUri || !hasMongoScheme || hasMongoPlaceholder) {
    throw new Error('Production configuration error: MONGODB_URI must be a valid MongoDB URI and not a placeholder.');
  }

  const jwtSecret = typeof env.JWT_SECRET === 'string' ? env.JWT_SECRET.trim() : '';
  if (jwtSecret.length < 32 || KNOWN_WEAK_SECRETS.has(jwtSecret.toLowerCase())) {
    throw new Error('Production configuration error: JWT_SECRET must be at least 32 characters and not a weak placeholder.');
  }
}

/**
 * Resolves a finite hop count for Express `trust proxy` and rejects blind boolean `true`.
 */
function resolveTrustProxy(rawValue = process.env.TRUST_PROXY_HOPS) {
  if (rawValue === undefined || rawValue === null) {
    return false;
  }

  const trimmed = String(rawValue).trim();
  if (!trimmed) {
    return false;
  }

  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 5) {
    throw new Error('Configuration error: TRUST_PROXY_HOPS must be an integer between 0 and 5.');
  }

  return parsed === 0 ? false : parsed;
}

/**
 * Creates an in-memory rate limiter for authentication endpoints.
 * Limitation: in-memory counters reset on process restart and are not shared across instances.
 */
function createAuthRateLimiter({ windowMs = 15 * 60 * 1000, max = 20, message } = {}) {
  return rateLimit({
    windowMs,
    limit: max,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({
        success: false,
        message: message || 'Too many authentication attempts. Please wait before trying again.',
      });
    },
  });
}

function sanitizeErrorMessage(error) {
  const raw = error?.message ? String(error.message) : 'Unknown error';
  return raw.replace(/mongodb(?:\+srv)?:\/\/[^\s]+/gi, 'mongodb://[redacted]');
}

module.exports = {
  validateProductionConfig,
  resolveTrustProxy,
  createAuthRateLimiter,
  sanitizeErrorMessage,
};
