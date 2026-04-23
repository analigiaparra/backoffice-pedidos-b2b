'use strict';

const { z } = require('zod');

const createCustomerSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().toLowerCase().email().max(160),
  phone: z.string().trim().min(6).max(40).optional().nullable(),
});

const updateCustomerSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().toLowerCase().email().max(160).optional(),
  phone: z.string().trim().min(6).max(40).optional().nullable(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field is required',
});

const listCustomersSchema = z.object({
  search: z.string().trim().max(160).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

module.exports = {
  createCustomerSchema,
  updateCustomerSchema,
  listCustomersSchema,
  idParamSchema,
};
