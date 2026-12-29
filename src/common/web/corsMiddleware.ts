import { type NextFunction, type Request, type RequestHandler, type Response } from 'express';

export const DEFAULT_CORS_ALLOWED_ORIGINS: readonly string[] = [
  'http://localhost:8081',
  'http://127.0.0.1:8081',
  'http://localhost:19006',
  'http://localhost:5173',
];

const ALLOWED_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Authorization, Content-Type, Accept';

function normalizeOrigin(origin: string): string {
  const trimmed = origin.trim();
  let end = trimmed.length;
  while (end > 0 && trimmed[end - 1] === '/') {
    end -= 1;
  }
  return trimmed.slice(0, end);
}

export function parseCorsAllowedOrigins(raw?: string): readonly string[] {
  if (raw === undefined || raw.trim().length === 0) {
    return DEFAULT_CORS_ALLOWED_ORIGINS;
  }
  const parsed = raw
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => origin.length > 0);
  return parsed.length > 0 ? parsed : DEFAULT_CORS_ALLOWED_ORIGINS;
}

export function createCorsMiddleware(
  allowedOrigins: readonly string[] = DEFAULT_CORS_ALLOWED_ORIGINS,
): RequestHandler {
  const allowedOriginSet = new Set(allowedOrigins.map(normalizeOrigin));

  return (req: Request, res: Response, next: NextFunction): void => {
    const origin = req.header('origin');
    if (origin !== undefined && allowedOriginSet.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', ALLOWED_METHODS);
      res.setHeader('Access-Control-Allow-Headers', ALLOWED_HEADERS);
      if (req.method === 'OPTIONS') {
        res.status(204).send();
        return;
      }
    }
    next();
  };
}
