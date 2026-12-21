import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.errors.map((e) => ({ path: e.path.join('.'), message: e.message })),
    });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err && (err as { code: number }).code === 11000) {
    res.status(409).json({ error: 'Duplicate resource' });
    return;
  }

  const message = err instanceof Error ? err.message : 'Internal server error';
  const status = err && typeof err === 'object' && 'status' in err ? Number((err as { status: number }).status) : 500;
  if (status >= 500) {
    console.error('[Error]', err);
  }
  res.status(status).json({ error: status >= 500 ? 'Internal server error' : message });
}
