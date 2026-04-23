// Controladores de la Customers API.
// Usa SQL parametrizado (namedPlaceholders) para evitar SQL injection.

'use strict';

const { getPool } = require('../config/db');
const { HttpError } = require('../middleware/errorHandler');
const { encodeCursor, decodeCursor } = require('../utils/cursor');

// Columnas publicas del cliente. No exponemos deleted_at.
const CUSTOMER_COLS = 'id, name, email, phone, created_at';

async function create(req, res) {
  const pool = getPool();
  const { name, email, phone } = req.body;

  try {
    const [result] = await pool.execute(
      `INSERT INTO customers (name, email, phone) VALUES (:name, :email, :phone)`,
      { name, email, phone: phone ?? null }
    );
    const [[row]] = await pool.execute(
      `SELECT ${CUSTOMER_COLS} FROM customers WHERE id = :id`,
      { id: result.insertId }
    );
    return res.status(201).json(row);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw new HttpError(409, 'EMAIL_ALREADY_EXISTS', 'A customer with that email already exists');
    }
    throw err;
  }
}

async function getById(req, res) {
  const pool = getPool();
  const { id } = req.params;

  const [[row]] = await pool.execute(
    `SELECT ${CUSTOMER_COLS} FROM customers
     WHERE id = :id AND deleted_at IS NULL`,
    { id }
  );
  if (!row) throw new HttpError(404, 'CUSTOMER_NOT_FOUND');
  return res.json(row);
}

async function list(req, res) {
  const pool = getPool();
  const { search, cursor, limit } = req.query;
  const cursorId = decodeCursor(cursor);

  const where = ['deleted_at IS NULL'];
  const params = { limit };

  if (search) {
    where.push('(name LIKE :search OR email LIKE :search)');
    params.search = `%${search}%`;
  }
  if (cursorId) {
    where.push('id < :cursorId'); // paginamos en orden descendente por id
    params.cursorId = cursorId;
  }

  const sql = `
    SELECT ${CUSTOMER_COLS}
    FROM customers
    WHERE ${where.join(' AND ')}
    ORDER BY id DESC
    LIMIT :limit
  `;
  const [rows] = await pool.execute(sql, params);

  const nextCursor = rows.length === limit ? encodeCursor(rows[rows.length - 1].id) : null;
  return res.json({ items: rows, next_cursor: nextCursor });
}

async function update(req, res) {
  const pool = getPool();
  const { id } = req.params;
  const fields = req.body;

  const keys = Object.keys(fields);
  const setClause = keys.map((k) => `${k} = :${k}`).join(', ');

  try {
    const [result] = await pool.execute(
      `UPDATE customers SET ${setClause}
       WHERE id = :id AND deleted_at IS NULL`,
      { ...fields, id }
    );
    if (result.affectedRows === 0) throw new HttpError(404, 'CUSTOMER_NOT_FOUND');

    const [[row]] = await pool.execute(
      `SELECT ${CUSTOMER_COLS} FROM customers WHERE id = :id`,
      { id }
    );
    return res.json(row);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw new HttpError(409, 'EMAIL_ALREADY_EXISTS');
    }
    throw err;
  }
}

async function remove(req, res) {
  const pool = getPool();
  const { id } = req.params;

  const [result] = await pool.execute(
    `UPDATE customers SET deleted_at = CURRENT_TIMESTAMP
     WHERE id = :id AND deleted_at IS NULL`,
    { id }
  );
  if (result.affectedRows === 0) throw new HttpError(404, 'CUSTOMER_NOT_FOUND');
  return res.status(204).send();
}

module.exports = { create, getById, list, update, remove };
