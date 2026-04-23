'use strict';

const express = require('express');
const { z } = require('zod');
const { validate } = require('../middleware/validate');
const { asyncHandler } = require('../middleware/errorHandler');
const authController = require('../controllers/authController');

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

const router = express.Router();

router.post('/login', validate(loginSchema), asyncHandler(authController.login));

module.exports = router;
