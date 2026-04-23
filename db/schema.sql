-- ============================================================
--  Backoffice de Pedidos B2B - Esquema MySQL
--  Usa utf8mb4 para soporte completo de caracteres.
-- ============================================================

CREATE DATABASE IF NOT EXISTS backoffice
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE backoffice;

-- ------------------------------------------------------------
-- CUSTOMERS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(160) NOT NULL,
  email       VARCHAR(160) NOT NULL,
  phone       VARCHAR(40)  NULL,
  deleted_at  TIMESTAMP    NULL DEFAULT NULL,          -- soft-delete opcional
  created_at  TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_customers_email (email),
  KEY ix_customers_name (name)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- PRODUCTS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id           INT UNSIGNED  NOT NULL AUTO_INCREMENT,
  sku          VARCHAR(64)   NOT NULL,
  name         VARCHAR(200)  NOT NULL,
  price_cents  INT UNSIGNED  NOT NULL DEFAULT 0,        -- precio en centavos para evitar floats
  stock        INT           NOT NULL DEFAULT 0,
  created_at   TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_products_sku (sku),
  KEY ix_products_name (name)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- ORDERS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS orders (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  customer_id   INT UNSIGNED NOT NULL,
  status        ENUM('CREATED','CONFIRMED','CANCELED') NOT NULL DEFAULT 'CREATED',
  total_cents   INT UNSIGNED NOT NULL DEFAULT 0,
  confirmed_at  TIMESTAMP    NULL DEFAULT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY ix_orders_customer (customer_id),
  KEY ix_orders_status (status),
  KEY ix_orders_created_at (created_at)
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- ORDER_ITEMS
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS order_items (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id          INT UNSIGNED NOT NULL,
  product_id        INT UNSIGNED NOT NULL,
  qty               INT UNSIGNED NOT NULL,
  unit_price_cents  INT UNSIGNED NOT NULL,
  subtotal_cents    INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  KEY ix_items_order (order_id),
  KEY ix_items_product (product_id),
  CONSTRAINT fk_items_order   FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ------------------------------------------------------------
-- IDEMPOTENCY_KEYS
--   Se usa para garantizar que POST /orders/:id/confirm sea
--   idempotente cuando el cliente reenvía la misma key.
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS idempotency_keys (
  `key`          VARCHAR(120) NOT NULL,
  target_type    VARCHAR(40)  NOT NULL,               -- p. ej. 'order_confirm'
  target_id      INT UNSIGNED NOT NULL,               -- id de la orden
  status         ENUM('IN_PROGRESS','DONE','FAILED') NOT NULL DEFAULT 'IN_PROGRESS',
  response_body  JSON         NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at     TIMESTAMP    NULL DEFAULT NULL,
  PRIMARY KEY (`key`),
  KEY ix_idem_target (target_type, target_id)
) ENGINE=InnoDB;
