export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err?.name === 'MulterError') {
    return res.status(400).json({ error: err.message });
  }

  if (err?.message === 'Only image files are allowed') {
    return res.status(400).json({ error: err.message });
  }

  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err?.status === 400)) {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }

  if (err?.type === 'entity.too.large' || err?.status === 413) {
    return res.status(413).json({ error: 'Request payload is too large' });
  }

  console.error('[API Error]', err);
  return res.status(500).json({ error: 'Internal server error' });
}
