'use strict';

const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const tickets = require('../controllers/ticketController');

router.get('/mine', authenticate, tickets.mine);

module.exports = router;
