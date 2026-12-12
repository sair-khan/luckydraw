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
    body('method').equals('email').withMessage('Sign up is available with an email address only'),
    body('email').trim().isEmail().withMessage('A valid email is required').normalizeEmail(),
    body('password')
      .isLength({ min: 8, max: 128 })
      .withMessage('Password must be at least 8 characters')
      .matches(/[A-Za-z]/)
      .withMessage('Password must contain at least one letter')
      .matches(/\d/)
      .withMessage('Password must contain at least one number'),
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

router.post(
  '/google',
  [body('credential').isString().isLength({ min: 20, max: 5000 }).withMessage('Missing Google sign-in token')],
  validate,
  controller.google
);

router.get('/me', authenticate, controller.me);

module.exports = router;
