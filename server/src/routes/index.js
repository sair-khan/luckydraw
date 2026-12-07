'use strict';

const router = require('express').Router();

router.use('/auth', require('./auth'));
router.use('/campaigns', require('./campaigns'));
router.use('/tickets', require('./tickets'));
router.use('/draws', require('./draws'));
router.use('/contact', require('./contact'));
router.use('/settings', require('./settings'));
router.use('/orders', require('./orders'));
router.use('/admin', require('./admin'));

module.exports = router;
