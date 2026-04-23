'use strict';

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const customersRoutes = require('./routes/customers');
const internalRoutes = require('./routes/internal');
const { errorHandler } = require('./middleware/errorHandler');

function buildApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
  if (process.env.NODE_ENV !== 'test') app.use(morgan('combined'));

  // Health check publico (para Docker/K8s/LB).
  app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'customers-api' }));

  app.use('/auth', authRoutes);
  app.use('/customers', customersRoutes);
  app.use('/internal', internalRoutes);

  // 404 controlado
  app.use((req, res) => res.status(404).json({ error: 'NOT_FOUND', path: req.path }));

  app.use(errorHandler);
  return app;
}

module.exports = { buildApp };
