// Manejo centralizado de errores. Los controladores pueden lanzar un HttpError
// con un status HTTP especifico, y cualquier otro error se convierte en 500.

'use strict';

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message || code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: err.code,
      message: err.message,
      details: err.details,
    });
  }

  // eslint-disable-next-line no-console
  console.error('[unhandled-error]', err);
  return res.status(500).json({ error: 'INTERNAL_ERROR' });
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = { HttpError, errorHandler, asyncHandler };
