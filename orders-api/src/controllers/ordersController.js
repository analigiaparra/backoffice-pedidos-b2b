// Controlador de ordenes.
//
// Puntos clave:
//   - POST /orders valida cliente en Customers API, luego bloquea productos con
//     SELECT ... FOR UPDATE dentro de una transaccion para evitar sobreventa.
//   - POST /orders/:id/confirm es idempotente: guarda la key antes de ejecutar,
//     detecta conflictos con ER_DUP_ENTRY y devuelve la respuesta previa si
//     existe.
//   - POST /orders/:id/cancel permite cancelar CREATED siempre, y CONFIRMED solo
//     dentro de 10 minutos desde confirmed_at. Restaura stock en ambos casos.

'use strict';

const { getPool } = require('../config/db');
const { HttpError } = require('../middleware/errorHandler');
const { encodeCursor, decodeCursor } = require('../utils/cursor');
const customersClient = require('../services/customersClient');

const CANCEL_CONFIRMED_WINDOW_MIN = 10;

// ---------- helpers ----------
async function loadOrder(conn, id) {
  const [[order]] = await conn.execute(
    `SELECT id, customer_id, status, total_cents, confirmed_at, created_at
     FROM orders WHERE id = :id`,
    { id }
  );
  if (!order) return null;
  const [items] = await conn.execute(
    `SELECT product_id, qty, unit_price_cents, subtotal_cents
     FROM order_items WHERE order_id = :id`,
    { id }
  );
  order.items = items;
  return order;
}

// ---------- POST /orders ----------
async function create(req, res) {
  const { customer_id, items } = req.body;

  // 1. Validar cliente (fuera de transaccion: es una llamada HTTP externa)
  const customer = await customersClient.getCustomerById(customer_id);

  // 2. Reservar stock y crear orden en una transaccion
  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Bloqueamos las filas de productos involucrados para evitar condiciones de carrera.
    const ids = [...new Set(items.map((i) => i.product_id))];
    const placeholders = ids.map((_, i) => `:p${i}`).join(',');
    const idParams = Object.fromEntries(ids.map((v, i) => [`p${i}`, v]));

    const [products] = await conn.execute(
      `SELECT id, price_cents, stock FROM products
       WHERE id IN (${placeholders}) FOR UPDATE`,
      idParams
    );
    const productMap = new Map(products.map((p) => [p.id, p]));

    // Validar existencia y stock antes de tocar nada.
    for (const it of items) {
      const p = productMap.get(it.product_id);
      if (!p) throw new HttpError(404, 'PRODUCT_NOT_FOUND', `Product ${it.product_id} not found`);
      if (p.stock < it.qty) {
        throw new HttpError(409, 'INSUFFICIENT_STOCK',
          `Not enough stock for product ${it.product_id}`,
          { product_id: it.product_id, available: p.stock, requested: it.qty });
      }
    }

    // Calcular total y preparar inserts
    let total = 0;
    const enriched = items.map((it) => {
      const p = productMap.get(it.product_id);
      const subtotal = p.price_cents * it.qty;
      total += subtotal;
      return {
        product_id: it.product_id,
        qty: it.qty,
        unit_price_cents: p.price_cents,
        subtotal_cents: subtotal,
      };
    });

    const [orderResult] = await conn.execute(
      `INSERT INTO orders (customer_id, status, total_cents)
       VALUES (:customer_id, 'CREATED', :total)`,
      { customer_id, total }
    );
    const orderId = orderResult.insertId;

    for (const e of enriched) {
      await conn.execute(
        `INSERT INTO order_items (order_id, product_id, qty, unit_price_cents, subtotal_cents)
         VALUES (:order_id, :product_id, :qty, :unit_price_cents, :subtotal_cents)`,
        { order_id: orderId, ...e }
      );
      await conn.execute(
        `UPDATE products SET stock = stock - :qty WHERE id = :id`,
        { qty: e.qty, id: e.product_id }
      );
    }

    await conn.commit();

    return res.status(201).json({
      id: orderId,
      customer_id,
      status: 'CREATED',
      total_cents: total,
      items: enriched,
      customer,
    });
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- GET /orders/:id ----------
async function getById(req, res) {
  const pool = getPool();
  const order = await loadOrder(pool, req.params.id);
  if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND');
  return res.json(order);
}

// ---------- GET /orders ----------
async function list(req, res) {
  const pool = getPool();
  const { status, from, to, cursor, limit } = req.query;
  const cursorId = decodeCursor(cursor);

  const where = ['1=1'];
  const params = { limit };
  if (status) { where.push('status = :status'); params.status = status; }
  if (from)   { where.push('created_at >= :from'); params.from = from; }
  if (to)     { where.push('created_at <= :to');   params.to = to; }
  if (cursorId) { where.push('id < :cursorId'); params.cursorId = cursorId; }

  const [rows] = await pool.execute(
    `SELECT id, customer_id, status, total_cents, created_at
     FROM orders
     WHERE ${where.join(' AND ')}
     ORDER BY id DESC
     LIMIT :limit`,
    params
  );
  const nextCursor = rows.length === limit ? encodeCursor(rows[rows.length - 1].id) : null;
  return res.json({ items: rows, next_cursor: nextCursor });
}

// ---------- POST /orders/:id/confirm ----------
// Idempotente mediante X-Idempotency-Key.
async function confirm(req, res) {
  const { id } = req.params;
  const key = req.headers['x-idempotency-key'];
  if (!key || typeof key !== 'string' || key.length === 0) {
    throw new HttpError(400, 'MISSING_IDEMPOTENCY_KEY',
      'X-Idempotency-Key header is required');
  }

  const pool = getPool();
  const ttlMin = Number(process.env.IDEMPOTENCY_TTL_MINUTES || 1440);

  // 1. Intentamos reservar la key. Si ya existe, devolvemos la respuesta previa.
  try {
    await pool.execute(
      `INSERT INTO idempotency_keys (\`key\`, target_type, target_id, status, expires_at)
       VALUES (:key, 'order_confirm', :target_id, 'IN_PROGRESS',
               DATE_ADD(NOW(), INTERVAL :ttl MINUTE))`,
      { key, target_id: id, ttl: ttlMin }
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      // La key ya se uso: devolver respuesta previa (si esta lista) o 409.
      const [[existing]] = await pool.execute(
        `SELECT target_id, status, response_body FROM idempotency_keys WHERE \`key\` = :key`,
        { key }
      );
      if (existing.target_id !== Number(id)) {
        throw new HttpError(409, 'IDEMPOTENCY_KEY_MISMATCH',
          'Idempotency key already used for a different order');
      }
      if (existing.status === 'DONE') {
        return res.status(200).json(existing.response_body);
      }
      throw new HttpError(409, 'IDEMPOTENCY_IN_PROGRESS',
        'A request with this key is still being processed');
    }
    throw err;
  }

  // 2. Ejecutar la confirmacion real en una transaccion.
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [[order]] = await conn.execute(
      `SELECT id, status FROM orders WHERE id = :id FOR UPDATE`,
      { id }
    );
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND');

    if (order.status === 'CANCELED') {
      throw new HttpError(409, 'ORDER_CANCELED', 'Cannot confirm a canceled order');
    }

    if (order.status === 'CREATED') {
      await conn.execute(
        `UPDATE orders
         SET status = 'CONFIRMED', confirmed_at = CURRENT_TIMESTAMP
         WHERE id = :id`,
        { id }
      );
    }
    // Si ya estaba CONFIRMED, no volvemos a tocar la fila; devolvemos igualmente
    // la orden confirmada para mantener una respuesta idempotente estable.

    const full = await loadOrder(conn, id);
    await conn.commit();

    // 3. Guardar respuesta en la key idempotente.
    await pool.execute(
      `UPDATE idempotency_keys
       SET status = 'DONE', response_body = :body
       WHERE \`key\` = :key`,
      { body: JSON.stringify(full), key }
    );

    return res.json(full);
  } catch (err) {
    await conn.rollback();
    await pool.execute(
      `UPDATE idempotency_keys SET status = 'FAILED' WHERE \`key\` = :key`,
      { key }
    );
    throw err;
  } finally {
    conn.release();
  }
}

// ---------- POST /orders/:id/cancel ----------
async function cancel(req, res) {
  const { id } = req.params;
  const pool = getPool();
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const [[order]] = await conn.execute(
      `SELECT id, status, confirmed_at FROM orders WHERE id = :id FOR UPDATE`,
      { id }
    );
    if (!order) throw new HttpError(404, 'ORDER_NOT_FOUND');

    if (order.status === 'CANCELED') {
      throw new HttpError(409, 'ORDER_ALREADY_CANCELED');
    }

    if (order.status === 'CONFIRMED') {
      const confirmedAt = new Date(order.confirmed_at);
      const diffMin = (Date.now() - confirmedAt.getTime()) / 60000;
      if (diffMin > CANCEL_CONFIRMED_WINDOW_MIN) {
        throw new HttpError(409, 'CANCEL_WINDOW_EXPIRED',
          `Confirmed orders can only be canceled within ${CANCEL_CONFIRMED_WINDOW_MIN} minutes`);
      }
    }

    // Restaurar stock
    const [items] = await conn.execute(
      `SELECT product_id, qty FROM order_items WHERE order_id = :id`,
      { id }
    );
    for (const it of items) {
      await conn.execute(
        `UPDATE products SET stock = stock + :qty WHERE id = :product_id`,
        { qty: it.qty, product_id: it.product_id }
      );
    }

    await conn.execute(
      `UPDATE orders SET status = 'CANCELED' WHERE id = :id`,
      { id }
    );

    const full = await loadOrder(conn, id);
    await conn.commit();
    return res.json(full);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { create, getById, list, confirm, cancel };
