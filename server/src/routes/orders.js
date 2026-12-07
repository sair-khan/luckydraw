'use strict';

const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const orders = require('../controllers/orderController');

router.use(authenticate);

router.post('/', orders.create);
router.get('/mine', orders.mine);
router.get('/:orderId', orders.getOne);
router.post('/:orderId/method', orders.changeMethod);
router.post('/:orderId/proof', orders.submitProof);
router.post('/:orderId/test-pay', orders.testPay); // TEST gateway, off unless enabled
router.post('/:orderId/cancel', orders.cancel);

module.exports = router;
