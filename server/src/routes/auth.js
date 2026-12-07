'use strict';

const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const controller = require('../controllers/authController');

router.post(
  '/register',
  [
    body('name').trim().isLength({ min: 2, max: 80 }).withMessage('Name must be 2-80 characters'),
    body('method').isIn(['email', 'whatsapp', 'sms']).withMessage('Choose email, WhatsApp or phone number'),
    body('email')
      .if(body('method').custom((v) => v === 'email'))
      .trim()
      .isEmail()
      .withMessage('A valid email is required')
      .normalizeEmail(),
    body('number')
      .if(body('method').custom((v) => v !== 'email'))
      .trim()
      .isLength({ min: 8, max: 25 })
      .withMessage('A valid mobile number is required'),
    body('password').isLength({ min: 8, max: 128 }).withMessage('Password must be at least 8 characters'),
  ],
  validate,
  controller.register
);

router.post(
  '/verify-otp',
  [
    body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
    body('code').trim().isLength({ min: 4, max: 12 }).withMessage('Enter the 6-digit code'),
  ],
  validate,
  controller.verifyOtp
);

router.post(
  '/resend-otp',
  [body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail()],
  validate,
  controller.resendOtp
);

router.post(
  '/login',
  [
    body('identifier').optional().isString().trim(),
    body('email').optional().isString().trim(),
    body('password').notEmpty().withMessage('Password is required'),
    body().custom((v) => {
      if (!(v.identifier || v.email)) throw new Error('Email or mobile number is required');
      return true;
    }),
  ],
  validate,
  controller.login
);

router.get('/me', authenticate, controller.me);

module.exports = router;
