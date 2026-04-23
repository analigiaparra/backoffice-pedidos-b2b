// Endpoints internos consumidos solo por otros servicios (p. ej. Orders API).
// Protegidos con SERVICE_TOKEN, no con JWT de operador.

'use strict';

const express = require('express');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const { serviceAuth } = require('../middleware/auth');
const controller = require('../controllers/customersController');
const { idParamSchema } = require('../schemas/customerSchema');

const router = express.Router();

router.use(serviceAuth);

router.get(
  '/customers/:id',
  validate(idParamSchema, 'params'),
  asyncHandler(controller.getById)
);

module.exports = router;
