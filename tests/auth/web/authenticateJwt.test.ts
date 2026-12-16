import express, { type Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import {
  type AuthenticatedRequest,
  createAuthenticateJwtMiddleware,
} from '../../../src/auth/web/authenticateJwt.js';
import { createErrorHandler } from '../../../src/common/web/errorHandler.js';

function createProtectedTestApp(tokenProvider: JwtTokenProvider): Express {
  const app = express();
  app.disable('x-powered-by');
  app.get('/protected', createAuthenticateJwtMiddleware(tokenProvider), (req, res) => {
    const memberId = (req as AuthenticatedRequest).authenticatedMemberId;
    res.status(200).json({ memberId });
  });
  app.use(createErrorHandler());
  return app;
}

describe('createAuthenticateJwtMiddleware', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-16T00:00:00.000Z');

  it('유효한 Bearer 액세스 토큰으로 보호 경로 접근을 허용하고 세션 쿠키를 생성하지 않는다', async () => {
    const tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(baseTimeMs),
    );
    const app = createProtectedTestApp(tokenProvider);
    const token = tokenProvider.createAccessToken(99);

    const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ memberId: 99 });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('Authorization 헤더가 누락되면 401 AUTHENTICATION_REQUIRED를 반환한다', async () => {
    const tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800));
    const app = createProtectedTestApp(tokenProvider);

    const response = await request(app).get('/protected');

    expect(response.status).toBe(401);
    expect(response.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);
    expect(response.body.message).toBe('인증이 필요합니다.');
    expect(typeof response.body.timestamp).toBe('string');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it.each(['Basic abc123', 'Bearer', 'token-only'])(
    'Bearer 형식이 아닌 Authorization 헤더를 401 INVALID_TOKEN으로 거절한다: %s',
    async (headerValue) => {
      const tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800));
      const app = createProtectedTestApp(tokenProvider);

      const response = await request(app).get('/protected').set('Authorization', headerValue);

      expect(response.status).toBe(401);
      expect(response.body.code).toBe(AuthErrorCode.INVALID_TOKEN);
    },
  );

  it('서명이 변조된 토큰을 401 INVALID_TOKEN으로 거절한다', async () => {
    const tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(baseTimeMs),
    );
    const app = createProtectedTestApp(tokenProvider);
    const token = tokenProvider.createAccessToken(1);
    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;

    const response = await request(app)
      .get('/protected')
      .set('Authorization', `Bearer ${tampered}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe(AuthErrorCode.INVALID_TOKEN);
    expect(response.body.message).toBe('유효하지 않은 액세스 토큰입니다.');
  });

  it('만료된 토큰을 401 EXPIRED_TOKEN으로 거절한다', async () => {
    let nowMs = baseTimeMs;
    const tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(nowMs),
    );
    const app = createProtectedTestApp(tokenProvider);
    const token = tokenProvider.createAccessToken(1);

    nowMs = baseTimeMs + 1801 * 1000;
    const response = await request(app).get('/protected').set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    expect(response.body.message).toBe('만료된 액세스 토큰입니다.');
  });
});
