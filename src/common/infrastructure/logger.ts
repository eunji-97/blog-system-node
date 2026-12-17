import pino, { type Logger } from 'pino';

export function createLogger(level: string = process.env['LOG_LEVEL'] ?? 'info'): Logger {
  return pino({
    level,
    redact: {
      paths: [
        'password',
        'rawPassword',
        'currentRawPassword',
        'newRawPassword',
        'passwordHash',
        'refreshToken',
        'refreshTokenHash',
        '*.password',
        '*.rawPassword',
        '*.currentRawPassword',
        '*.newRawPassword',
        '*.passwordHash',
        '*.refreshToken',
        '*.refreshTokenHash',
        'req.headers.authorization',
      ],
      censor: '[REDACTED]',
    },
  });
}
