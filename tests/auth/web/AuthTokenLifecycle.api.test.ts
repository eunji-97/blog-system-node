import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { AuthService } from '../../../src/auth/application/AuthService.js';
import { RefreshTokenRevocationEventListener } from '../../../src/auth/application/RefreshTokenRevocationEventListener.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { BcryptPasswordHasher } from '../../../src/auth/infrastructure/BcryptPasswordHasher.js';
import { CryptoRefreshTokenGenerator } from '../../../src/auth/infrastructure/CryptoRefreshTokenGenerator.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { Sha256RefreshTokenHasher } from '../../../src/auth/infrastructure/Sha256RefreshTokenHasher.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

describe('POST /api/v1/auth/refresh & /logout (토큰 수명주기 API)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-17T00:00:00.000Z');
  const refreshExpirationSeconds = 1_209_600;

  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let passwordHasher: BcryptPasswordHasher;
  let tokenProvider: JwtTokenProvider;
  let refreshTokenHasher: Sha256RefreshTokenHasher;

  beforeEach(async () => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    refreshTokenHasher = new Sha256RefreshTokenHasher();
    tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800, refreshExpirationSeconds),
      () => new Date(nowMs),
    );

    const memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      new RefreshTokenRevocationEventListener(refreshTokenRepository),
    );
    await memberService.register('lifecycle@example.com', 'Password1!', '토큰회원1');
  });

  function buildApp() {
    const memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      new RefreshTokenRevocationEventListener(refreshTokenRepository),
    );
    const authService = new AuthService({
      memberRepository,
      passwordHasher,
      tokenProvider,
      refreshTokenRepository,
      refreshTokenGenerator: new CryptoRefreshTokenGenerator(),
      refreshTokenHasher,
      refreshTokenExpirationSeconds: refreshExpirationSeconds,
      clock: () => new Date(nowMs),
    });
    return createApp({ memberService, authService, tokenProvider });
  }

  it('유효한 리프레시 토큰으로 재발급 시 기존 토큰을 폐기하고 신규 토큰 쌍을 발급한다 (AC24, AC25, AC33)', async () => {
    const app = buildApp();
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'lifecycle@example.com',
      rawPassword: 'Password1!',
    });
    const firstRefreshToken = loginRes.body.refreshToken as string;

    nowMs = baseTimeMs + 1801 * 1000; // 액세스 토큰 만료 이후에도 재발급 가능
    const refreshRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: firstRefreshToken });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.tokenType).toBe('Bearer');
    expect(refreshRes.body.expiresInSeconds).toBe(1800);
    expect(refreshRes.body.refreshTokenExpiresInSeconds).toBe(refreshExpirationSeconds);
    expect(refreshRes.body.refreshToken).not.toBe(firstRefreshToken);
    expect(refreshRes.headers['set-cookie']).toBeUndefined();

    const newAccessToken = refreshRes.body.accessToken as string;
    const meRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${newAccessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.email).toBe('lifecycle@example.com');
  });

  it('폐기된 토큰 재사용 시 패밀리 전체를 폐기하고 직후 최신 토큰 재발급 요청도 401로 차단한다 (AC26, AC27, AC33)', async () => {
    const app = buildApp();
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'lifecycle@example.com',
      rawPassword: 'Password1!',
    });
    const rt1 = loginRes.body.refreshToken as string;

    const rotateRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 });
    const rt2 = rotateRes.body.refreshToken as string;

    const reuseRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt1 });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.code).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
    expect(JSON.stringify(reuseRes.body)).not.toContain(rt1);
    expect(JSON.stringify(reuseRes.body)).not.toContain(refreshTokenHasher.hash(rt1).value);
    expect(reuseRes.headers['set-cookie']).toBeUndefined();

    const latestRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt2 });
    expect(latestRes.status).toBe(401);
    expect(latestRes.body.code).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
    expect(JSON.stringify(latestRes.body)).not.toContain(rt2);
  });

  it('만료되었거나 존재하지 않는 리프레시 토큰 재발급 요청을 401로 거절한다 (AC28, AC29)', async () => {
    const app = buildApp();
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'lifecycle@example.com',
      rawPassword: 'Password1!',
    });
    const rt = loginRes.body.refreshToken as string;

    const absentRes = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: 'unknown-refresh-token' });
    expect(absentRes.status).toBe(401);
    expect(absentRes.body.code).toBe(AuthErrorCode.INVALID_REFRESH_TOKEN);

    nowMs = baseTimeMs + refreshExpirationSeconds * 1000;
    const expiredRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken: rt });
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_REFRESH_TOKEN);
  });

  it('로그아웃 시 204를 반환하고 재발급을 차단하며, 중복 로그아웃은 204로 멱등 처리한다 (AC30, AC31, AC33)', async () => {
    const app = buildApp();
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'lifecycle@example.com',
      rawPassword: 'Password1!',
    });
    const rt = loginRes.body.refreshToken as string;

    const logoutRes1 = await request(app).post('/api/v1/auth/logout').send({ refreshToken: rt });
    expect(logoutRes1.status).toBe(204);
    expect(logoutRes1.text).toBe('');
    expect(logoutRes1.headers['set-cookie']).toBeUndefined();

    const refreshAfterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: rt });
    expect(refreshAfterLogout.status).toBe(401);

    const logoutRes2 = await request(app).post('/api/v1/auth/logout').send({ refreshToken: rt });
    expect(logoutRes2.status).toBe(204);
  });

  it('미존재 토큰 로그아웃은 401, 빈 요청 바디는 400을 반환한다 (AC32)', async () => {
    const app = buildApp();

    const absentLogout = await request(app)
      .post('/api/v1/auth/logout')
      .send({ refreshToken: 'unknown-token' });
    expect(absentLogout.status).toBe(401);
    expect(absentLogout.body.code).toBe(AuthErrorCode.INVALID_REFRESH_TOKEN);

    for (const path of ['/api/v1/auth/refresh', '/api/v1/auth/logout']) {
      const blankRes = await request(app).post(path).send({ refreshToken: '   ' });
      expect(blankRes.status).toBe(400);
      expect(blankRes.body.code).toBe('INVALID_INPUT');

      const missingRes = await request(app).post(path).send({});
      expect(missingRes.status).toBe(400);
      expect(missingRes.body.code).toBe('INVALID_INPUT');
    }
  });
});
