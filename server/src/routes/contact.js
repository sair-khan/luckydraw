'use strict';

const router = require('express').Router();
const { body } = require('express-validator');
const rateLimit = require('express-rate-limit');
const validate = require('../middleware/validate');
const { optionalAuth } = require('../middleware/auth');
const contact = require('../controllers/contactController');

const limiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many messages sent. Please try again later.' },
});

router.post(
  '/',
  limiter,
  optionalAuth,
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Please enter your name (2-80 characters)'),
    body('email').trim().isEmail().withMessage('Please enter a valid email address'),
    body('subject').trim().isLength({ min: 3, max: 140 }).withMessage('Subject must be 3-140 characters'),
    body('message').trim().isLength({ min: 10, max: 3000 }).withMessage('Message must be 10-3000 characters'),
  ],
  validate,
  contact.submit
);

module.exports = router;
