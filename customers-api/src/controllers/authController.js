// Login minimo del operador. En esta prueba tecnica el usuario/clave vive en
// variables de entorno; en produccion apuntaria a una tabla de usuarios.

'use strict';

const { signToken } = require('../utils/jwt');
const { HttpError } = require('../middleware/errorHandler');

async function login(req, res) {
  const { username, password } = req.body;
  const expectedUser = process.env.OPERATOR_USER;
  const expectedPass = process.env.OPERATOR_PASSWORD;

  if (username !== expectedUser || password !== expectedPass) {
    throw new HttpError(401, 'INVALID_CREDENTIALS');
  }

  const token = signToken({ sub: username, role: 'operator' });
  return res.json({ token, token_type: 'Bearer' });
}

module.exports = { login };
