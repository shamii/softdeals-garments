const { z } = require('zod');

/**
 * validate({ body, query, params }) — parses each part with its zod schema,
 * replaces it with the parsed (coerced, stripped) value, or responds 400.
 */
const validate = (schemas) => (req, _res, next) => {
  try {
    for (const part of ['params', 'query', 'body']) {
      if (schemas[part]) req[part] = schemas[part].parse(req[part] ?? {});
    }
    next();
  } catch (err) {
    next(err);
  }
};

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const idParams = z.object({ id: objectId });

module.exports = { validate, objectId, idParams, z };
