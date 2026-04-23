-- ============================================================
--  Datos de ejemplo para el Backoffice de Pedidos B2B
-- ============================================================

USE backoffice;

-- Clientes de ejemplo
INSERT INTO customers (name, email, phone) VALUES
  ('ACME Corp',        'ops@acme.com',       '+57 300 111 1111'),
  ('Globex S.A.',      'compras@globex.com', '+57 300 222 2222'),
  ('Initech',          'sales@initech.io',   '+57 300 333 3333');

-- Productos de ejemplo (precios en centavos)
INSERT INTO products (sku, name, price_cents, stock) VALUES
  ('SKU-001', 'Licencia ERP Pro',        129900, 100),
  ('SKU-002', 'Modulo Analytics',         89900,  50),
  ('SKU-003', 'Soporte Premium Anual',   249900,  25),
  ('SKU-004', 'Integracion API',          49900, 200);
