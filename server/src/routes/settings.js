'use strict';

const router = require('express').Router();
const { optionalAuth } = require('../middleware/auth');
const settings = require('../controllers/settingsController');

router.get('/public', optionalAuth, settings.getPublic);

module.exports = router;
