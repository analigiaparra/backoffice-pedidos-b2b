// Lambda orquestador: POST /orchestrator/create-and-confirm-order
//
// Flujo:
//   1. Validar payload (Zod).
//   2. (Opcional) Validar cliente en Customers /internal.
//   3. Crear orden en Orders API (POST /orders).
//   4. Confirmar orden en Orders API con X-Idempotency-Key.
//   5. Devolver JSON consolidado (customer + order + items) con correlationId.
//
// Manejo de errores:
//   - ValidationError Zod => 400.
//   - Errores HTTP de las APIs subyacentes se propagan con su status original.
//   - Cualquier otro => 500.

'use strict';

const { orchestratorSchema } = require('./schemas/orchestratorSchema');
const customersClient = require('./clients/customersClient');
const ordersClient = require('./clients/ordersClient');

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  };
}

function parseBody(event) {
  if (!event || event.body == null) return {};
  if (typeof event.body === 'object') return event.body;
  try {
    return JSON.parse(event.body);
  } catch {
    return null; // invalido
  }
}

exports.orchestrate = async (event) => {
  const raw = parseBody(event);
  if (raw === null) {
    return jsonResponse(400, { success: false, error: 'INVALID_JSON' });
  }

  const parsed = orchestratorSchema.safeParse(raw);
  if (!parsed.success) {
    return jsonResponse(400, {
      success: false,
      error: 'VALIDATION_ERROR',
      details: parsed.error.flatten(),
    });
  }
  const { customer_id, items, idempotency_key, correlation_id } = parsed.data;

  try {
    // 1. Validar cliente (opcional pero el PDF lo pide explicitamente).
    const customer = await customersClient.getCustomerById(customer_id);

    // 2. Crear orden.
    const created = await ordersClient.createOrder({ customer_id, items });

    // 3. Confirmar orden con idempotencia.
    const confirmed = await ordersClient.confirmOrder(created.id, idempotency_key);

    // 4. Respuesta consolidada.
    return jsonResponse(201, {
      success: true,
      correlationId: correlation_id || null,
      data: {
        customer: {
          id: customer.id,
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
        },
        order: {
          id: confirmed.id,
          status: confirmed.status,
          total_cents: confirmed.total_cents,
          items: confirmed.items,
        },
      },
    });
  } catch (err) {
    // Los clientes axios lanzan un error con err.response si hubo respuesta HTTP
    if (err.response) {
      return jsonResponse(err.response.status, {
        success: false,
        correlationId: correlation_id || null,
        error: err.response.data?.error || 'UPSTREAM_ERROR',
        message: err.response.data?.message,
        upstream: err.response.data,
      });
    }
    // eslint-disable-next-line no-console
    console.error('[orchestrator]', err);
    return jsonResponse(500, {
      success: false,
      correlationId: correlation_id || null,
      error: 'INTERNAL_ERROR',
      message: err.message,
    });
  }
};
