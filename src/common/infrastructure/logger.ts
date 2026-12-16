import pino, { type Logger } from 'pino';

export function createLogger(level: string = process.env['LOG_LEVEL'] ?? 'info'): Logger {
  return pino({
    level,
    redact: {
      paths: [
        'password',
        'rawPassword',
        'passwordHash',
        '*.password',
        '*.rawPassword',
        '*.passwordHash',
        'req.headers.authorization',
      ],
      censor: '[REDACTED]',
    },
  });
}
