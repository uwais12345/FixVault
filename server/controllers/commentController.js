const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const Fix = require('../models/Fix');
const Comment = require('../models/Comment');

function validationFailed(req, res) {
  const validation = validationResult(req);
  if (validation.isEmpty()) {
    return false;
  }

  res.status(400).json({
    success: false,
    message: 'Invalid input.',
    errors: validation.array().map(({ path, msg }) => ({ field: path, message: msg })),
  });
  return true;
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

async function createComment(req, res) {
  if (validationFailed(req, res)) return;
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid fix ID.' });
  }
  if (!validId(req.auth?.userId)) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  if (typeof req.body.text !== 'string') {
    return res.status(400).json({ success: false, message: 'Comment text must be text.' });
  }

  const trimmedText = req.body.text.trim();
  if (!trimmedText) {
    return res.status(400).json({ success: false, message: 'Comment text cannot be empty.' });
  }

  const fixExists = await Fix.exists({ _id: req.params.id });
  if (!fixExists) {
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }

  const comment = await Comment.create({
    fix: req.params.id,
    user: req.auth.userId,
    text: trimmedText,
  });

  const parentStillExists = await Fix.exists({ _id: req.params.id });
  if (!parentStillExists) {
    await Comment.deleteOne({ _id: comment._id });
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }

  await comment.populate('user', 'name');
  return res.status(201).json({ success: true, data: { comment } });
}

async function getComments(req, res) {
  if (validationFailed(req, res)) return;
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid fix ID.' });
  }

  const fixExists = await Fix.exists({ _id: req.params.id });
  if (!fixExists) {
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }

  const comments = await Comment.find({ fix: req.params.id })
    .sort({ createdAt: 1, _id: 1 })
    .populate('user', 'name');

  return res.status(200).json({ success: true, data: { comments } });
}

module.exports = {
  createComment,
  getComments,
};
