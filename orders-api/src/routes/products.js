'use strict';

const express = require('express');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const { jwtAuth } = require('../middleware/auth');
const controller = require('../controllers/productsController');
const {
  createProductSchema,
  updateProductSchema,
  listProductsSchema,
  idParamSchema,
} = require('../schemas/productSchema');

const router = express.Router();
router.use(jwtAuth);

router.post('/', validate(createProductSchema), asyncHandler(controller.create));
router.get('/', validate(listProductsSchema, 'query'), asyncHandler(controller.list));
router.get('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.getById));
router.patch(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateProductSchema),
  asyncHandler(controller.patch)
);

module.exports = router;
