function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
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

  console.error(error);
  return res.status(500).json({
    success: false,
    message: 'Internal server error.',
  });
}

module.exports = errorHandler;
