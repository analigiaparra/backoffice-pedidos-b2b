// Tests de integracion de Customers API con Supertest.
//
// Estos tests requieren MySQL accesible en DB_HOST:DB_PORT con la base
// inicializada (schema.sql ya cargado). Si no hay MySQL disponible se
// omiten automaticamente para que `npm test` no falle en un sandbox.

'use strict';

require('dotenv').config();

const request = require('supertest');
const { buildApp } = require('../src/app');
const { getPool, closePool } = require('../src/config/db');
const { signToken } = require('../src/utils/jwt');

// Variables de test por defecto, sobreescribibles por entorno.
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
process.env.SERVICE_TOKEN = process.env.SERVICE_TOKEN || 'test-service-token';
process.env.OPERATOR_USER = process.env.OPERATOR_USER || 'admin';
process.env.OPERATOR_PASSWORD = process.env.OPERATOR_PASSWORD || 'admin123';

let describeIfDb = describe;
let app;
let token;

beforeAll(async () => {
  try {
    await getPool().query('SELECT 1');
  } catch {
    // Sin MySQL, saltamos toda la suite.
    describeIfDb = describe.skip;
    return;
  }
  app = buildApp();
  token = signToken({ sub: 'admin', role: 'operator' });

  // Limpiamos la tabla para empezar de cero.
  await getPool().query('DELETE FROM customers');
});

afterAll(async () => {
  await closePool();
});

describeIfDb('Customers API', () => {
  test('POST /auth/login devuelve JWT con credenciales correctas', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ username: 'admin', password: 'admin123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.token_type).toBe('Bearer');
  });

  test('POST /customers crea un cliente y rechaza email duplicado', async () => {
    const payload = { name: 'ACME', email: 'ops@acme.com', phone: '+57 300' };

    const created = await request(app)
      .post('/customers')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(created.status).toBe(201);
    expect(created.body.id).toBeDefined();
    expect(created.body.email).toBe('ops@acme.com');

    const duplicate = await request(app)
      .post('/customers')
      .set('Authorization', `Bearer ${token}`)
      .send(payload);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe('EMAIL_ALREADY_EXISTS');
  });

  test('GET /internal/customers/:id requiere SERVICE_TOKEN', async () => {
    const created = await request(app)
      .post('/customers')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Globex', email: 'compras@globex.com' });
    const id = created.body.id;

    const unauthorized = await request(app).get(`/internal/customers/${id}`);
    expect(unauthorized.status).toBe(401);

    const ok = await request(app)
      .get(`/internal/customers/${id}`)
      .set('Authorization', `Bearer ${process.env.SERVICE_TOKEN}`);
    expect(ok.status).toBe(200);
    expect(ok.body.id).toBe(id);
  });
});
