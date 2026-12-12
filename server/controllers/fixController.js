const mongoose = require('mongoose');
const { validationResult } = require('express-validator');
const Fix = require('../models/Fix');
const Comment = require('../models/Comment');

const editableFields = [
  'title',
  'errorMessage',
  'rootCause',
  'solution',
  'tags',
  'environment',
  'severity',
];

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

function populateAuthor(query) {
  return query.populate('author', 'name email');
}

async function createFix(req, res) {
  if (validationFailed(req, res)) return;

  const fix = await Fix.create({
    title: req.body.title,
    errorMessage: req.body.errorMessage,
    rootCause: req.body.rootCause,
    solution: req.body.solution,
    tags: req.body.tags ?? [],
    environment: req.body.environment,
    severity: req.body.severity,
    author: req.auth.userId,
  });

  await fix.populate('author', 'name email');
  return res.status(201).json({ success: true, data: { fix } });
}

async function getAllFixes(req, res) {
  const fixes = await Fix.find()
    .sort({ createdAt: -1 })
    .populate('author', 'name email');
  return res.status(200).json({ success: true, data: { fixes } });
}

async function searchFixes(req, res) {
  if (validationFailed(req, res)) return;

  if (typeof req.query.q !== 'string') {
    return res.status(400).json({ success: false, message: 'Search query must be text.' });
  }

  const searchTerm = req.query.q.trim();
  if (!searchTerm) {
    return res.status(400).json({ success: false, message: 'Search query cannot be empty.' });
  }

  const fixes = await Fix.find(
    { $text: { $search: searchTerm } },
    { score: { $meta: 'textScore' } },
  )
    .sort({ score: { $meta: 'textScore' }, createdAt: -1, _id: -1 })
    .populate('author', 'name email');

  return res.status(200).json({ success: true, data: { fixes } });
}

async function getFixById(req, res) {
  if (validationFailed(req, res)) return;
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid fix ID.' });
  }

  const fix = await populateAuthor(Fix.findById(req.params.id));
  if (!fix) {
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }
  return res.status(200).json({ success: true, data: { fix } });
}

async function updateFix(req, res) {
  if (validationFailed(req, res)) return;
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid fix ID.' });
  }

  const fix = await Fix.findById(req.params.id);
  if (!fix) {
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }
  if (fix.author.toString() !== req.auth.userId) {
    return res.status(403).json({ success: false, message: 'You cannot modify this fix.' });
  }

  for (const field of editableFields) {
    if (Object.hasOwn(req.body, field)) {
      fix[field] = req.body[field];
    }
  }
  await fix.save();
  await fix.populate('author', 'name email');
  return res.status(200).json({ success: true, data: { fix } });
}

async function deleteFix(req, res) {
  if (validationFailed(req, res)) return;
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid fix ID.' });
  }

  const fix = await Fix.findById(req.params.id);
  if (!fix) {
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }
  if (fix.author.toString() !== req.auth.userId) {
    return res.status(403).json({ success: false, message: 'You cannot modify this fix.' });
  }

  const deletedFix = await Fix.findOneAndDelete({
    _id: fix._id,
    author: req.auth.userId,
  });
  if (!deletedFix) {
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }

  await Comment.deleteMany({ fix: deletedFix._id });
  return res.status(200).json({ success: true, data: { id: deletedFix._id.toString() } });
}

async function toggleUpvote(req, res) {
  if (validationFailed(req, res)) return;
  if (!validId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid fix ID.' });
  }
  if (!validId(req.auth?.userId)) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }

  const userObjectId = new mongoose.Types.ObjectId(req.auth.userId);
  const updatedFix = await Fix.findOneAndUpdate(
    { _id: req.params.id },
    [
      {
        $set: {
          upvotes: {
            $cond: [
              { $in: [userObjectId, { $ifNull: ['$upvotes', []] }] },
              {
                $filter: {
                  input: { $ifNull: ['$upvotes', []] },
                  as: 'id',
                  cond: { $ne: ['$$id', userObjectId] },
                },
              },
              {
                $setUnion: [{ $ifNull: ['$upvotes', []] }, [userObjectId]],
              },
            ],
          },
        },
      },
    ],
    { returnDocument: 'after', updatePipeline: true },
  );

  if (!updatedFix) {
    return res.status(404).json({ success: false, message: 'Fix not found.' });
  }

  const hasUpvoted = updatedFix.upvotes.some((id) => id.equals(userObjectId));

  return res.status(200).json({
    success: true,
    data: {
      fixId: updatedFix._id.toString(),
      upvoteCount: updatedFix.upvotes.length,
      hasUpvoted,
    },
  });
}

module.exports = {
  createFix,
  getAllFixes,
  searchFixes,
  getFixById,
  updateFix,
  deleteFix,
  toggleUpvote,
};
