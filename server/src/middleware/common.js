import { ZodError } from 'zod';
import { HttpError, forbidden } from '../lib/errors.js';
import { config } from '../config.js';
import { invalidateCache } from '../lib/cache.js';

/**
 * CSRF protection for cookie-authenticated APIs: state-changing requests must carry a
 * custom header. Browsers cannot attach it cross-site without a CORS preflight, and
 * CORS only allows the configured storefront origins.
 */
export function csrfGuard(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('x-qirevane-client') !== 'web') throw forbidden('Missing client header.');
  next();
}

/** Parse and replace req.body / store parsed query in req.q. */
export const validateBody = (schema) => (req, _res, next) => {
  req.body = schema.parse(req.body ?? {});
  next();
};
export const validateQuery = (schema) => (req, _res, next) => {
  req.q = schema.parse(req.query ?? {});
  next();
};

/** Any successful admin write invalidates cached public responses. */
export function invalidateOnWrite(req, res, next) {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    res.on('finish', () => { if (res.statusCode < 400) invalidateCache(); });
  }
  next();
}

export function notFoundHandler(req, res) {
  res.status(404).json({ error: 'Not found.' });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof ZodError) {
    const fields = {};
    for (const issue of err.issues) {
      const key = issue.path.join('.') || '_';
      if (!fields[key]) fields[key] = issue.message;
    }
    return res.status(400).json({ error: 'Please check the highlighted fields.', fields });
  }
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...(err.details ? { details: err.details } : {}) });
  if (err?.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'A record with this value already exists.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Malformed JSON body.' });
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: 'Image is too large.' });
  if (err?.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong. Please try again.', ...(config.isProd ? {} : { debug: String(err?.message || err) }) });
}
