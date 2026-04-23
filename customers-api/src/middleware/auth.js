// Dos middlewares de autenticacion:
//   - jwtAuth: para clientes humanos (operadores). Verifica Bearer <JWT>.
//   - serviceAuth: para llamadas servicio-a-servicio (Orders -> Customers /internal).
//     Compara un SERVICE_TOKEN plano enviado como Bearer.

'use strict';

const { verifyToken } = require('../utils/jwt');

function extractBearer(req) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
}

function jwtAuth(req, res, next) {
  const token = extractBearer(req);
  if (!token) return res.status(401).json({ error: 'UNAUTHORIZED' });
  try {
    req.user = verifyToken(token);
    return next();
  } catch {
    return res.status(401).json({ error: 'INVALID_TOKEN' });
  }
}

function serviceAuth(req, res, next) {
  const token = extractBearer(req);
  if (!token || token !== process.env.SERVICE_TOKEN) {
    return res.status(401).json({ error: 'UNAUTHORIZED_SERVICE' });
  }
  return next();
}

module.exports = { jwtAuth, serviceAuth };
