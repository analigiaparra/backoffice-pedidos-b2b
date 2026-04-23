'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const productsRoutes = require('./routes/products');
const ordersRoutes = require('./routes/orders');
const { errorHandler } = require('./middleware/errorHandler');

function buildApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('combined'));

  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'orders-api' }));

  app.use('/auth', authRoutes);
  app.use('/products', productsRoutes);
  app.use('/orders', ordersRoutes);

  app.use((req, res) => res.status(404).json({ error: 'NOT_FOUND', path: req.path }));
  app.use(errorHandler);
  return app;
}

module.exports = { buildApp };
