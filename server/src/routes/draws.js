'use strict';

const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { requireTicketHolder } = require('../middleware/liveAccess');
const draws = require('../controllers/drawController');

// Public summary (winners are only included after the draw completes).
router.get('/:drawId', draws.get);

// Live Draw Access Gatekeeper: must be logged in AND hold a ticket for this draw.
router.get('/:drawId/live', authenticate, requireTicketHolder, draws.live);

module.exports = router;
