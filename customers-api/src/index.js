'use strict';

require('dotenv').config();

const { buildApp } = require('./app');

const port = Number(process.env.PORT || 3001);
const app = buildApp();

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`[customers-api] listening on port ${port}`);
});
