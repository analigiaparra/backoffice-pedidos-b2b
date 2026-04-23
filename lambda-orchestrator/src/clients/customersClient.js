// Cliente opcional: el Lambda podria consultar directamente Customers /internal
// para enriquecer la respuesta. En este proyecto delegamos esa parte a Orders
// API (que ya valida el cliente), pero lo incluimos por si se desea llamar a
// Customers directamente.

'use strict';

const axios = require('axios');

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
  const { data } = await baseClient().get(`/internal/customers/${id}`);
  return data;
}

module.exports = { getCustomerById };
