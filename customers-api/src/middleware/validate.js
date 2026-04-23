// Middleware genérico de validación con Zod.
// Permite validar body, query o params con el mismo helper.

'use strict';

function validate(schema, property = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[property]);
    if (!result.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        details: result.error.flatten(),
      });
    }
    req[property] = result.data;
    return next();
  };
}

module.exports = { validate };
