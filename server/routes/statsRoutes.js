const express = require('express');
const authenticate = require('../middleware/authenticate');
const { getStats } = require('../controllers/statsController');

const router = express.Router();

router.use(authenticate);
router.get('/', getStats);

module.exports = router;
