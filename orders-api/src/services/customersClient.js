// Cliente HTTP para consultar Customers API desde Orders API.
// Usa el SERVICE_TOKEN para llamar al endpoint /internal.

'use strict';

const axios = require('axios');
const { HttpError } = require('../middleware/errorHandler');

function baseClient() {
  return axios.create({
    baseURL: process.env.CUSTOMERS_API_BASE,
    timeout: 5000,
    headers: {
      Authorization: `Bearer ${process.env.SERVICE_TOKEN}`,
    },
  });
}

async function getCustomerById(id) {
  try {
    const { data } = await baseClient().get(`/internal/customers/${id}`);
    return data;
  } catch (err) {
    if (err.response?.status === 404) {
      throw new HttpError(404, 'CUSTOMER_NOT_FOUND', 'Customer not found in Customers API');
    }
    if (err.response?.status === 401) {
      throw new HttpError(500, 'CUSTOMERS_API_AUTH_ERROR', 'Bad SERVICE_TOKEN configured');
    }
    throw new HttpError(
      502,
      'CUSTOMERS_API_UNAVAILABLE',
      'Customers API is not reachable',
      { cause: err.message }
    );
  }
}

module.exports = { getCustomerById };
