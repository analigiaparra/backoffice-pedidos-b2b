'use strict';

const { z } = require('zod');

const createProductSchema = z.object({
  sku: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(200),
  price_cents: z.number().int().min(0),
  stock: z.number().int().min(0).default(0),
});

const updateProductSchema = z.object({
  price_cents: z.number().int().min(0).optional(),
  stock: z.number().int().min(0).optional(),
  name: z.string().trim().min(1).max(200).optional(),
}).refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const listProductsSchema = z.object({
  search: z.string().trim().max(160).optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

module.exports = {
  createProductSchema,
  updateProductSchema,
  listProductsSchema,
  idParamSchema,
};
