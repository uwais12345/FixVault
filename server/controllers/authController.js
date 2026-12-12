const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const User = require('../models/User');

function safeUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

async function register(req, res) {
  const validation = validationResult(req);
  if (!validation.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input.',
      errors: validation.array().map(({ path, msg }) => ({ field: path, message: msg })),
    });
  }

  const email = req.body.email;
  if (await User.exists({ email })) {
    return res.status(400).json({
      success: false,
      message: 'Email is already registered.',
    });
  }

  const passwordHash = await bcrypt.hash(req.body.password, 12);
  const user = await User.create({
    name: req.body.name,
    email,
    passwordHash,
  });

  return res.status(201).json({
    success: true,
    data: { user: safeUser(user) },
  });
}

async function login(req, res) {
  const validation = validationResult(req);
  if (!validation.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Invalid input.',
      errors: validation.array().map(({ path, msg }) => ({ field: path, message: msg })),
    });
  }

  const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
  const passwordMatches = user
    ? await bcrypt.compare(req.body.password, user.passwordHash)
    : false;

  if (!passwordMatches) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password.',
    });
  }

  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured.');
  }

  const token = jwt.sign(
    { sub: user._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '1h' },
  );

  return res.status(200).json({
    success: true,
    data: {
      token,
      user: safeUser(user),
    },
  });
}

async function getMe(req, res) {
  const user = await User.findById(req.auth.userId);
  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
  }

  return res.status(200).json({
    success: true,
    data: { user: safeUser(user) },
  });
}

module.exports = { register, login, getMe, safeUser };
