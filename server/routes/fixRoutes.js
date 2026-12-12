const express = require('express');
const { body, param, query } = require('express-validator');
const authenticate = require('../middleware/authenticate');
const {
  createFix,
  getAllFixes,
  searchFixes,
  getFixById,
  updateFix,
  deleteFix,
  toggleUpvote,
} = require('../controllers/fixController');
const {
  createComment,
  getComments,
} = require('../controllers/commentController');

const router = express.Router();
const environments = ['dev', 'staging', 'prod'];
const severities = ['low', 'medium', 'high'];
const editableFields = [
  'title',
  'errorMessage',
  'rootCause',
  'solution',
  'tags',
  'environment',
  'severity',
];

const requiredText = (field, label, maxLength = 10000) => body(field)
  .isString()
  .withMessage(`${label} must be text.`)
  .trim()
  .notEmpty()
  .withMessage(`${label} is required.`)
  .isLength({ max: maxLength })
  .withMessage(`${label} is too long.`);

const tagsValidation = [
  body('tags').optional().isArray().withMessage('Tags must be an array of strings.'),
  body('tags.*')
    .isString()
    .withMessage('Tags must be an array of strings.')
    .trim()
    .notEmpty()
    .withMessage('Tags cannot be empty.'),
];

const createValidation = [
  requiredText('title', 'Title', 160),
  requiredText('errorMessage', 'Error message'),
  requiredText('rootCause', 'Root cause'),
  requiredText('solution', 'Solution'),
  body('environment').isIn(environments).withMessage('Environment must be dev, staging, or prod.'),
  body('severity').isIn(severities).withMessage('Severity must be low, medium, or high.'),
  ...tagsValidation,
];

const idValidation = param('id').isMongoId().withMessage('Fix ID must be a valid MongoDB ObjectId.');
const maxSearchLength = 200;
const maxCommentLength = 1000;
const searchValidation = [
  query('q')
    .exists({ values: 'undefined' })
    .withMessage('Search query is required.')
    .bail()
    .isString()
    .withMessage('Search query must be text.')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Search query cannot be empty.')
    .isLength({ max: maxSearchLength })
    .withMessage(`Search query must be ${maxSearchLength} characters or fewer.`),
];
const commentValidation = [
  body('text')
    .exists({ values: 'undefined' })
    .withMessage('Comment text is required.')
    .bail()
    .isString()
    .withMessage('Comment text must be text.')
    .bail()
    .trim()
    .notEmpty()
    .withMessage('Comment text cannot be empty.')
    .isLength({ max: maxCommentLength })
    .withMessage(`Comment text must be ${maxCommentLength} characters or fewer.`),
];

const updateValidation = [
  body().custom((payload) => {
    if (!payload || Array.isArray(payload) || typeof payload !== 'object') {
      throw new Error('Request body must be an object.');
    }

    const keys = Object.keys(payload);
    if (keys.length === 0 || keys.some((key) => !editableFields.includes(key))) {
      throw new Error('Provide editable fix fields only.');
    }
    return true;
  }),
  body('title').optional().isString().withMessage('Title must be text.')
    .trim().notEmpty().withMessage('Title cannot be empty.')
    .isLength({ max: 160 }).withMessage('Title must be 160 characters or fewer.'),
  body('errorMessage').optional().isString().withMessage('Error message must be text.')
    .trim().notEmpty().withMessage('Error message cannot be empty.'),
  body('rootCause').optional().isString().withMessage('Root cause must be text.')
    .trim().notEmpty().withMessage('Root cause cannot be empty.'),
  body('solution').optional().isString().withMessage('Solution must be text.')
    .trim().notEmpty().withMessage('Solution cannot be empty.'),
  body('environment').optional().isIn(environments)
    .withMessage('Environment must be dev, staging, or prod.'),
  body('severity').optional().isIn(severities)
    .withMessage('Severity must be low, medium, or high.'),
  ...tagsValidation,
];

router.use(authenticate);

router.post('/', createValidation, createFix);
router.get('/', getAllFixes);
router.get('/search', searchValidation, searchFixes);
router.get('/:id', idValidation, getFixById);
router.put('/:id', idValidation, updateValidation, updateFix);
router.delete('/:id', idValidation, deleteFix);
router.post('/:id/upvote', idValidation, toggleUpvote);
router.post('/:id/comments', idValidation, commentValidation, createComment);
router.get('/:id/comments', idValidation, getComments);

module.exports = router;
