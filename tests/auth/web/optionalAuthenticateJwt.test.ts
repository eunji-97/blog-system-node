import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import {
  type AuthenticatedRequest,
  createOptionalAuthenticateJwtMiddleware,
} from '../../../src/auth/web/authenticateJwt.js';
import { createErrorHandler } from '../../../src/common/web/errorHandler.js';

function createOptionalTestApp(tokenProvider: JwtTokenProvider): Express {
  const app = express();
  app.disable('x-powered-by');
  app.get('/optional', createOptionalAuthenticateJwtMiddleware(tokenProvider), (req, res) => {
    const memberId = (req as AuthenticatedRequest).authenticatedMemberId ?? null;
    res.status(200).json({ memberId });
  });
  app.use(createErrorHandler());
  return app;
}

describe('createOptionalAuthenticateJwtMiddleware', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-21T00:00:00.000Z');

  it('Authorization 헤더가 없으면 비회원(authenticatedMemberId=undefined)으로 통과시킨다 (R51)', async () => {
    const tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(baseTimeMs),
    );
    const app = createOptionalTestApp(tokenProvider);

    const response = await request(app).get('/optional');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ memberId: null });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('유효한 Bearer 액세스 토큰이 있으면 authenticatedMemberId를 설정한다 (R51)', async () => {
    const tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(baseTimeMs),
    );
    const app = createOptionalTestApp(tokenProvider);
    const token = tokenProvider.createAccessToken(42);

    const response = await request(app).get('/optional').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ memberId: 42 });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it.each(['', 'Basic abc123', 'Bearer', 'Bearer invalid.jwt.token', 'token-only'])(
    'Authorization 헤더가 잘못된 형식이거나 무효 토큰이면 401 INVALID_TOKEN으로 거절한다: %s (R51, AC103)',
    async (headerValue) => {
      const tokenProvider = new JwtTokenProvider(
        JwtConfig.create(secret, 1800),
        () => new Date(baseTimeMs),
      );
      const app = createOptionalTestApp(tokenProvider);

      const response = await request(app).get('/optional').set('Authorization', headerValue);

      expect(response.status).toBe(401);
      expect(response.body.code).toBe(AuthErrorCode.INVALID_TOKEN);
      expect(response.headers['set-cookie']).toBeUndefined();
    },
  );

  it('만료된 Bearer 토큰이 전달되면 401 EXPIRED_TOKEN으로 거절한다 (R51, AC103)', async () => {
    let nowMs = baseTimeMs;
    const tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(nowMs),
    );
    const app = createOptionalTestApp(tokenProvider);
    const token = tokenProvider.createAccessToken(7);

    nowMs = baseTimeMs + 1801 * 1000;
    const response = await request(app).get('/optional').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    expect(response.headers['set-cookie']).toBeUndefined();
  });
});
