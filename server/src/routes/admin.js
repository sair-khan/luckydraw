'use strict';

const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate, requireAdmin } = require('../middleware/auth');
const admin = require('../controllers/adminController');
const manage = require('../controllers/adminManageController');

router.use(authenticate, requireAdmin);

router.get('/overview', admin.overview);

router.get('/campaigns', admin.list);
router.post(
  '/campaigns',
  [
    body('title').trim().isLength({ min: 3, max: 140 }).withMessage('Title must be 3-140 characters'),
    body('ticketPrice').isFloat({ min: 0 }).withMessage('Ticket price must be 0 or more'),
    body('maxTickets').isInt({ min: 1 }).withMessage('Max tickets must be at least 1'),
    body('endsAt').isISO8601().withMessage('A valid end date/time is required'),
    body('prizes').isArray({ min: 1 }).withMessage('Add at least one prize tier'),
  ],
  validate,
  admin.create
);
router.get('/campaigns/:id', admin.get);
router.put('/campaigns/:id', admin.update);
router.delete('/campaigns/:id', admin.remove);
router.get('/campaigns/:id/financials', admin.financials);

router.post('/campaigns/:id/publish', admin.publish);
router.post('/campaigns/:id/close-sales', admin.closeSales);
router.post('/campaigns/:id/start-draw', admin.startDraw);
router.post('/campaigns/:id/cancel', admin.cancel);

// --- System management ---
router.get('/system', manage.system);

router.get('/users', manage.listUsers);
router.patch('/users/:id', manage.updateUser);
router.post(
  '/users/:id/reset-password',
  [body('password').isLength({ min: 8, max: 72 }).withMessage('Password must be 8-72 characters')],
  validate,
  manage.resetPassword
);

router.get('/tickets', manage.listTickets);
router.get('/draws', manage.listDraws);

router.get('/messages', manage.listMessages);
router.patch('/messages/:id', manage.updateMessage);
router.delete('/messages/:id', manage.deleteMessage);

module.exports = router;
