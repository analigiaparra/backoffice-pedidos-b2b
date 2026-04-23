'use strict';

const { getPool } = require('../config/db');
const { HttpError } = require('../middleware/errorHandler');
const { encodeCursor, decodeCursor } = require('../utils/cursor');

const PRODUCT_COLS = 'id, sku, name, price_cents, stock, created_at';

async function create(req, res) {
  const pool = getPool();
  const { sku, name, price_cents, stock } = req.body;

  try {
    const [result] = await pool.execute(
      `INSERT INTO products (sku, name, price_cents, stock)
       VALUES (:sku, :name, :price_cents, :stock)`,
      { sku, name, price_cents, stock }
    );
    const [[row]] = await pool.execute(
      `SELECT ${PRODUCT_COLS} FROM products WHERE id = :id`,
      { id: result.insertId }
    );
    return res.status(201).json(row);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      throw new HttpError(409, 'SKU_ALREADY_EXISTS');
    }
    throw err;
  }
}

async function getById(req, res) {
  const pool = getPool();
  const [[row]] = await pool.execute(
    `SELECT ${PRODUCT_COLS} FROM products WHERE id = :id`,
    { id: req.params.id }
  );
  if (!row) throw new HttpError(404, 'PRODUCT_NOT_FOUND');
  return res.json(row);
}

async function list(req, res) {
  const pool = getPool();
  const { search, cursor, limit } = req.query;
  const cursorId = decodeCursor(cursor);

  const where = ['1=1'];
  const params = { limit };

  if (search) {
    where.push('(name LIKE :search OR sku LIKE :search)');
    params.search = `%${search}%`;
  }
  if (cursorId) {
    where.push('id < :cursorId');
    params.cursorId = cursorId;
  }

  const [rows] = await pool.execute(
    `SELECT ${PRODUCT_COLS}
     FROM products
     WHERE ${where.join(' AND ')}
     ORDER BY id DESC
     LIMIT :limit`,
    params
  );
  const nextCursor = rows.length === limit ? encodeCursor(rows[rows.length - 1].id) : null;
  return res.json({ items: rows, next_cursor: nextCursor });
}

async function patch(req, res) {
  const pool = getPool();
  const { id } = req.params;
  const fields = req.body;
  const keys = Object.keys(fields);
  const setClause = keys.map((k) => `${k} = :${k}`).join(', ');

  const [result] = await pool.execute(
    `UPDATE products SET ${setClause} WHERE id = :id`,
    { ...fields, id }
  );
  if (result.affectedRows === 0) throw new HttpError(404, 'PRODUCT_NOT_FOUND');

  const [[row]] = await pool.execute(
    `SELECT ${PRODUCT_COLS} FROM products WHERE id = :id`,
    { id }
  );
  return res.json(row);
}

module.exports = { create, getById, list, patch };
