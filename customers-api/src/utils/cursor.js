// Codificacion simple de cursores en base64 para paginacion por id.
// No es seguridad, solo opacidad: permite evolucionar sin romper al cliente.

'use strict';

function encodeCursor(id) {
  if (id == null) return null;
  return Buffer.from(String(id), 'utf8').toString('base64url');
}

function decodeCursor(cursor) {
  if (!cursor) return null;
  try {
    const raw = Buffer.from(cursor, 'base64url').toString('utf8');
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

module.exports = { encodeCursor, decodeCursor };
