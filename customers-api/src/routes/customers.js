'use strict';

const express = require('express');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const { jwtAuth } = require('../middleware/auth');
const controller = require('../controllers/customersController');
const {
  createCustomerSchema,
  updateCustomerSchema,
  listCustomersSchema,
  idParamSchema,
} = require('../schemas/customerSchema');

const router = express.Router();

// Todas las rutas publicas requieren JWT del operador.
router.use(jwtAuth);

router.post('/', validate(createCustomerSchema), asyncHandler(controller.create));
router.get('/', validate(listCustomersSchema, 'query'), asyncHandler(controller.list));
router.get('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.getById));
router.put(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(updateCustomerSchema),
  asyncHandler(controller.update)
);
router.delete('/:id', validate(idParamSchema, 'params'), asyncHandler(controller.remove));

module.exports = router;
