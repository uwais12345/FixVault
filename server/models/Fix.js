const mongoose = require('mongoose');

const environments = ['dev', 'staging', 'prod'];
const severities = ['low', 'medium', 'high'];

const fixSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true,
    maxlength: 160,
  },
  errorMessage: {
    type: String,
    required: true,
    trim: true,
  },
  rootCause: {
    type: String,
    required: true,
    trim: true,
  },
  solution: {
    type: String,
    required: true,
    trim: true,
  },
  tags: {
    type: [{
      type: String,
      trim: true,
    }],
    default: [],
    validate: {
      validator: (tags) => tags.every((tag) => tag.length > 0),
      message: 'Tags cannot contain empty strings.',
    },
  },
  environment: {
    type: String,
    enum: environments,
    required: true,
  },
  severity: {
    type: String,
    enum: severities,
    required: true,
  },
  author: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  upvotes: {
    type: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    default: [],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

fixSchema.index(
  { errorMessage: 'text', title: 'text', tags: 'text' },
  { name: 'fix_text_search_idx' },
);

fixSchema.index(
  { createdAt: -1, _id: -1 },
  { name: 'fix_recent_idx' },
);

module.exports = mongoose.model('Fix', fixSchema);
