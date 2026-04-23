'use strict';

const { z } = require('zod');

const itemSchema = z.object({
  product_id: z.number().int().positive(),
  qty: z.number().int().positive(),
});

const createOrderSchema = z.object({
  customer_id: z.number().int().positive(),
  items: z.array(itemSchema).min(1),
});

const listOrdersSchema = z.object({
  status: z.enum(['CREATED', 'CONFIRMED', 'CANCELED']).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

module.exports = { createOrderSchema, listOrdersSchema, idParamSchema };
