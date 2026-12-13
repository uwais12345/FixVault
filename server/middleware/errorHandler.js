const { sanitizeErrorMessage } = require('../config/production');

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.type === 'entity.too.large' || error.status === 413) {
    return res.status(413).json({
      success: false,
      message: 'Request payload is too large.',
    });
  }

  if (error.type === 'entity.parse.failed' || (error instanceof SyntaxError && error.status === 400 && 'body' in error)) {
    return res.status(400).json({
      success: false,
      message: 'Invalid JSON request body.',
    });
  }

  if (error.code === 11000 && error.keyPattern?.email) {
    return res.status(400).json({
      success: false,
      message: 'Email is already registered.',
    });
  }

  if (error.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      message: 'Invalid input.',
    });
  }

  if (process.env.NODE_ENV === 'production') {
    console.error(`${error?.name || 'Error'}: ${sanitizeErrorMessage(error)}`);
  } else {
    console.error(error);
  }

  return res.status(500).json({
    success: false,
    message: 'Internal server error.',
  });
}

module.exports = errorHandler;
