const express = require('express');
const { body } = require('express-validator');
const authenticate = require('../middleware/authenticate');
const { register, login, getMe } = require('../controllers/authController');

const router = express.Router();

router.post(
  '/register',
  [
    body('name')
      .isString()
      .withMessage('Name must be text.')
      .trim()
      .notEmpty()
      .withMessage('Name is required.')
      .isLength({ max: 100 })
      .withMessage('Name must be 100 characters or fewer.'),
    body('email')
      .isEmail()
      .withMessage('Enter a valid email address.')
      .normalizeEmail(),
    body('password')
      .isString()
      .withMessage('Password must be text.')
      .isLength({ min: 8, max: 72 })
      .withMessage('Password must be between 8 and 72 characters.'),
  ],
  register,
);

router.post(
  '/login',
  [
    body('email')
      .isEmail()
      .withMessage('Enter a valid email address.')
      .normalizeEmail(),
    body('password')
      .isString()
      .withMessage('Password must be text.')
      .notEmpty()
      .withMessage('Password is required.'),
  ],
  login,
);

router.get('/me', authenticate, getMe);

module.exports = router;
