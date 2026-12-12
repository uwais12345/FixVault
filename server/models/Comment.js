const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema({
  fix: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Fix',
    required: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  text: {
    type: String,
    required: true,
    trim: true,
    minlength: [1, 'Comment text cannot be empty.'],
    maxlength: [1000, 'Comment text must be 1000 characters or fewer.'],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

commentSchema.index(
  { fix: 1, createdAt: 1, _id: 1 },
  { name: 'comment_fix_chronological_idx' },
);

module.exports = mongoose.model('Comment', commentSchema);
