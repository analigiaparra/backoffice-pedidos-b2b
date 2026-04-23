'use strict';

const axios = require('axios');

function baseClient() {
  return axios.create({
    baseURL: process.env.ORDERS_API_BASE,
    timeout: 10000,
    headers: {
      Authorization: `Bearer ${process.env.OPERATOR_JWT}`,
    },
  });
}

async function createOrder({ customer_id, items }) {
  const { data } = await baseClient().post('/orders', { customer_id, items });
  return data;
}

async function confirmOrder(orderId, idempotencyKey) {
  const { data } = await baseClient().post(
    `/orders/${orderId}/confirm`,
    {},
    { headers: { 'X-Idempotency-Key': idempotencyKey } }
  );
  return data;
}

module.exports = { createOrder, confirmOrder };
