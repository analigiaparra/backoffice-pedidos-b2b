'use strict';

const express = require('express');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const { jwtAuth } = require('../middleware/auth');
const controller = require('../controllers/ordersController');
const {
  createOrderSchema,
  listOrdersSchema,
  idParamSchema,
} = require('../schemas/orderSchema');

const router = express.Router();
router.use(jwtAuth);

router.post('/', validate(createOrderSchema), asyncHandler(controller.create));
router.get('/', validate(listOrdersSchema, 'query'), asyncHandler(controller.list));
router.get('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.getById));
router.post(
  '/:id/confirm',
  validate(idParamSchema, 'params'),
  asyncHandler(controller.confirm)
);
router.post(
  '/:id/cancel',
  validate(idParamSchema, 'params'),
  asyncHandler(controller.cancel)
);

module.exports = router;
