// Tests de integracion de Orders API.
//
// Estos tests mockean el cliente HTTP a Customers para no depender de la otra
// API en la corrida. Requieren MySQL accesible con el schema cargado.

'use strict';

require('dotenv').config();

// IMPORTANTE: Mock DEBE definirse antes de importar app/controllers.
jest.mock('../src/services/customersClient', () => ({
  getCustomerById: jest.fn().mockResolvedValue({
    id: 1,
    name: 'ACME',
    email: 'ops@acme.com',
    phone: '+57 300',
  }),
}));

const request = require('supertest');
const { buildApp } = require('../src/app');
const { getPool, closePool } = require('../src/config/db');
const { signToken } = require('../src/utils/jwt');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.OPERATOR_USER = process.env.OPERATOR_USER || 'admin';
process.env.OPERATOR_PASSWORD = process.env.OPERATOR_PASSWORD || 'admin123';
process.env.IDEMPOTENCY_TTL_MINUTES = process.env.IDEMPOTENCY_TTL_MINUTES || '60';

let describeIfDb = describe;
let app;
let token;
let productId;

beforeAll(async () => {
  try {
    await getPool().query('SELECT 1');
  } catch {
    describeIfDb = describe.skip;
    return;
  }
  app = buildApp();
  token = signToken({ sub: 'admin', role: 'operator' });

  // Limpiamos tablas en orden correcto (FKs).
  await getPool().query('DELETE FROM idempotency_keys');
  await getPool().query('DELETE FROM order_items');
  await getPool().query('DELETE FROM orders');
  await getPool().query('DELETE FROM products');

  const [res] = await getPool().execute(
    `INSERT INTO products (sku, name, price_cents, stock)
     VALUES (:sku, :name, :price, :stock)`,
    { sku: 'SKU-TEST', name: 'Widget Test', price: 129900, stock: 10 }
  );
  productId = res.insertId;
});

afterAll(async () => {
  await closePool();
});

describeIfDb('Orders API', () => {
  let orderId;

  test('POST /orders crea la orden y descuenta stock', async () => {
    const res = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ customer_id: 1, items: [{ product_id: productId, qty: 3 }] });

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('CREATED');
    expect(res.body.total_cents).toBe(129900 * 3);
    orderId = res.body.id;

    const [[product]] = await getPool().execute(
      `SELECT stock FROM products WHERE id = :id`,
      { id: productId }
    );
    expect(product.stock).toBe(7);
  });

  test('POST /orders/:id/confirm es idempotente', async () => {
    const key = 'test-idem-key-1';

    const first = await request(app)
      .post(`/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Idempotency-Key', key);
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('CONFIRMED');

    const second = await request(app)
      .post(`/orders/${orderId}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Idempotency-Key', key);
    expect(second.status).toBe(200);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.status).toBe('CONFIRMED');
    expect(second.body.total_cents).toBe(first.body.total_cents);

    // Mismo key con OTRA orden => 409 IDEMPOTENCY_KEY_MISMATCH
    const other = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ customer_id: 1, items: [{ product_id: productId, qty: 1 }] });

    const mismatch = await request(app)
      .post(`/orders/${other.body.id}/confirm`)
      .set('Authorization', `Bearer ${token}`)
      .set('X-Idempotency-Key', key);
    expect(mismatch.status).toBe(409);
    expect(mismatch.body.error).toBe('IDEMPOTENCY_KEY_MISMATCH');
  });

  test('POST /orders/:id/cancel restaura stock para orden CREATED', async () => {
    const created = await request(app)
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ customer_id: 1, items: [{ product_id: productId, qty: 2 }] });
    expect(created.status).toBe(201);

    const [[before]] = await getPool().execute(
      `SELECT stock FROM products WHERE id = :id`,
      { id: productId }
    );

    const canceled = await request(app)
      .post(`/orders/${created.body.id}/cancel`)
      .set('Authorization', `Bearer ${token}`);
    expect(canceled.status).toBe(200);
    expect(canceled.body.status).toBe('CANCELED');

    const [[after]] = await getPool().execute(
      `SELECT stock FROM products WHERE id = :id`,
      { id: productId }
    );
    expect(after.stock).toBe(before.stock + 2);
  });
});
