// Test del Lambda orquestador con clientes mockeados.

'use strict';

jest.mock('../src/clients/customersClient', () => ({
  getCustomerById: jest.fn(),
}));
jest.mock('../src/clients/ordersClient', () => ({
  createOrder: jest.fn(),
  confirmOrder: jest.fn(),
}));

const customersClient = require('../src/clients/customersClient');
const ordersClient = require('../src/clients/ordersClient');
const { orchestrate } = require('../src/handler');

describe('Lambda orchestrator', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('200 path: valida cliente, crea y confirma, devuelve JSON consolidado', async () => {
    customersClient.getCustomerById.mockResolvedValue({
      id: 1, name: 'ACME', email: 'ops@acme.com', phone: '+57',
    });
    ordersClient.createOrder.mockResolvedValue({
      id: 101, customer_id: 1, status: 'CREATED', total_cents: 389700,
      items: [{ product_id: 2, qty: 3, unit_price_cents: 129900, subtotal_cents: 389700 }],
    });
    ordersClient.confirmOrder.mockResolvedValue({
      id: 101, status: 'CONFIRMED', total_cents: 389700,
      items: [{ product_id: 2, qty: 3, unit_price_cents: 129900, subtotal_cents: 389700 }],
    });

    const event = {
      body: JSON.stringify({
        customer_id: 1,
        items: [{ product_id: 2, qty: 3 }],
        idempotency_key: 'abc-123',
        correlation_id: 'req-789',
      }),
    };

    const res = await orchestrate(event);
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(true);
    expect(body.correlationId).toBe('req-789');
    expect(body.data.order.status).toBe('CONFIRMED');
    expect(body.data.customer.id).toBe(1);
    expect(ordersClient.confirmOrder).toHaveBeenCalledWith(101, 'abc-123');
  });

  test('400 si el payload es invalido', async () => {
    const res = await orchestrate({ body: JSON.stringify({ customer_id: 'no-es-numero' }) });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).error).toBe('VALIDATION_ERROR');
  });

  test('propaga error HTTP upstream con su status original', async () => {
    customersClient.getCustomerById.mockResolvedValue({ id: 1 });
    const err = new Error('stock');
    err.response = { status: 409, data: { error: 'INSUFFICIENT_STOCK' } };
    ordersClient.createOrder.mockRejectedValue(err);

    const res = await orchestrate({
      body: JSON.stringify({
        customer_id: 1,
        items: [{ product_id: 2, qty: 999 }],
        idempotency_key: 'abc-123',
      }),
    });
    expect(res.statusCode).toBe(409);
    const body = JSON.parse(res.body);
    expect(body.success).toBe(false);
    expect(body.error).toBe('INSUFFICIENT_STOCK');
  });
});
