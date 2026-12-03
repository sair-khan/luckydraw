'use strict';

const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, optionalAuth } = require('../middleware/auth');
const campaigns = require('../controllers/campaignController');
const tickets = require('../controllers/ticketController');

router.get('/', campaigns.list);
router.get('/:id', optionalAuth, campaigns.get);
router.get('/:id/verification', campaigns.verification);

router.get('/:id/my-tickets', authenticate, tickets.myTicketsForCampaign);
router.post(
  '/:id/tickets',
  authenticate,
  [body('quantity').isInt({ min: 1, max: 100 }).withMessage('Quantity must be a whole number from 1 to 100')],
  validate,
  tickets.buy
);

module.exports = router;
