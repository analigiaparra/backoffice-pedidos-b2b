# Backoffice de Pedidos B2B

Sistema minimo compuesto por dos APIs y un Lambda orquestador.

- **Customers API** (`:3001`) - ABM de clientes + endpoint interno.
- **Orders API** (`:3002`) - Productos y ordenes con transacciones, idempotencia y cancelacion.
- **Lambda Orchestrator** (`:3003` en local) - Crea + confirma una orden en un solo endpoint.
- **MySQL 8** - Persistencia compartida por ambas APIs.

Stack: **Node.js 20 + Express + mysql2 + Zod + jsonwebtoken + Serverless Framework + Docker Compose**.

---

## 1. Estructura del repositorio

```
.
|-- customers-api/          # API de clientes (Express)
|-- orders-api/             # API de productos/ordenes (Express)
|-- lambda-orchestrator/    # Lambda HTTP (Serverless Framework)
|-- db/
|   |-- schema.sql          # Tablas MySQL
|   `-- seed.sql            # Datos de ejemplo
|-- docker-compose.yml
|-- README.md
`-- EXPLICACION.md          # Razonamiento y guia para defender la prueba
```

## 2. Variables de entorno

Copia los `.env.example` a `.env` en cada servicio:

```bash
cp customers-api/.env.example      customers-api/.env
cp orders-api/.env.example         orders-api/.env
cp lambda-orchestrator/.env.example lambda-orchestrator/.env
```

Variables clave:

| Variable | Donde | Descripcion |
|---|---|---|
| `JWT_SECRET` | ambas APIs y lambda | Debe ser el mismo string en Customers API y Orders API para que un JWT emitido en una sirva en la otra. |
| `SERVICE_TOKEN` | ambas APIs y lambda | Token plano usado por Orders API -> Customers `/internal`. |
| `OPERATOR_USER` / `OPERATOR_PASSWORD` | ambas APIs | Credenciales demo del operador para `POST /auth/login`. |
| `CUSTOMERS_API_BASE` | orders-api y lambda | `http://customers-api:3001` dentro de Docker, `http://localhost:3001` desde la maquina host. |
| `ORDERS_API_BASE` | lambda | `http://localhost:3002` desde la maquina host. |
| `OPERATOR_JWT` | lambda | JWT del operador obtenido via `POST /auth/login` a cualquiera de las APIs. |

## 3. Levantar localmente con Docker Compose

```bash
docker compose build
docker compose up -d
```

Verifica:

```bash
curl http://localhost:3001/health
curl http://localhost:3002/health
```

MySQL inicializa automaticamente `schema.sql` y `seed.sql` al primer arranque del volumen.

Para reinicializar la base:

```bash
docker compose down -v && docker compose up -d
```

## 4. Flujo de prueba rapido (cURL)

```bash
# 1) Login -> token JWT
TOKEN=$(curl -s -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"admin123"}' | jq -r .token)

# 2) Crear un cliente
curl -s -X POST http://localhost:3001/customers \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"ACME Corp","email":"ops@acme.com","phone":"+57 300 111"}' | jq

# 3) Crear un producto en Orders
curl -s -X POST http://localhost:3002/products \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"sku":"SKU-100","name":"ERP Pro","price_cents":129900,"stock":10}' | jq

# 4) Crear una orden (valida cliente en Customers API via /internal)
curl -s -X POST http://localhost:3002/orders \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"customer_id":1,"items":[{"product_id":1,"qty":2}]}' | jq

# 5) Confirmar orden con idempotencia
curl -s -X POST http://localhost:3002/orders/1/confirm \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Idempotency-Key: abc-123" | jq

# 6) Reintento con la misma key -> devuelve la misma respuesta, sin duplicar
curl -s -X POST http://localhost:3002/orders/1/confirm \
  -H "Authorization: Bearer $TOKEN" \
  -H "X-Idempotency-Key: abc-123" | jq
```

## 5. Lambda orquestador

### 5.1. Local con serverless-offline

```bash
cd lambda-orchestrator
npm install

# Genera un JWT en cualquiera de las APIs y pasalo en .env como OPERATOR_JWT
npm run dev   # levanta en http://localhost:3003
```

Invocacion:

```bash
curl -s -X POST http://localhost:3003/orchestrator/create-and-confirm-order \
  -H "Content-Type: application/json" \
  -d '{
    "customer_id": 1,
    "items": [{ "product_id": 2, "qty": 3 }],
    "idempotency_key": "abc-123",
    "correlation_id": "req-789"
  }' | jq
```

### 5.2. Exponer con ngrok (opcional)

```bash
ngrok http 3003
```

### 5.3. Desplegar en AWS

```bash
export CUSTOMERS_API_BASE=https://<publica>
export ORDERS_API_BASE=https://<publica>
export OPERATOR_JWT=<jwt-del-operador>
export SERVICE_TOKEN=<service-token>
serverless deploy
```

El endpoint publico se ve al final del deploy. Invocalo desde Postman/Insomnia con el mismo body del ejemplo.

## 6. Scripts NPM

Cada servicio expone:

| Script | Descripcion |
|---|---|
| `npm start` | Arranca en modo produccion |
| `npm run dev` | Arranca con nodemon / serverless-offline |
| `npm run build` | No-op (JS plano) |
| `npm test` | Corre Jest + Supertest |

## 7. OpenAPI

- `customers-api/openapi.yaml`
- `orders-api/openapi.yaml`
- `lambda-orchestrator/openapi.yaml`

Puedes visualizarlos con Swagger UI, Redocly o el preview de VSCode.

## 8. Criterios de aceptacion cubiertos

- [x] Customers y Orders funcionales, documentadas (OpenAPI) y con docker-compose.
- [x] Creacion de pedido: valida cliente, valida stock, calcula totales, crea CREATED y descuenta stock en **transaccion** con `FOR UPDATE`.
- [x] Confirmacion idempotente con `X-Idempotency-Key` (reintentos devuelven la misma respuesta).
- [x] Cancelacion restaura stock. CONFIRMED se puede cancelar solo en los primeros 10 minutos.
- [x] Lambda orquestador invocable por HTTP, devuelve JSON consolidado.
- [x] `/db/schema.sql` y `/db/seed.sql`.

Para el razonamiento detras de cada decision, ver [EXPLICACION.md](./EXPLICACION.md).
