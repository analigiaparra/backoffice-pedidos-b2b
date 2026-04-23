'use strict';

require('dotenv').config();

const { buildApp } = require('./app');

const port = Number(process.env.PORT || 3002);
const app = buildApp();

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`[orders-api] listening on port ${port}`);
});
