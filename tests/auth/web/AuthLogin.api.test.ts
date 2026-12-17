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

describe('POST /api/v1/auth/login (회원 로그인 API)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  let memberRepository: InMemoryMemberRepository;
  let passwordHasher: BcryptPasswordHasher;
  let tokenProvider: JwtTokenProvider;

  beforeEach(async () => {
    memberRepository = new InMemoryMemberRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800));

    const memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      new RefreshTokenRevocationEventListener(new InMemoryRefreshTokenRepository()),
    );
    await memberService.register('member@example.com', 'Password1!', '로그인회원1');
  });

  function buildApp() {
    const authService = new AuthService({
      memberRepository,
      passwordHasher,
      tokenProvider,
      refreshTokenRepository: new InMemoryRefreshTokenRepository(),
      refreshTokenGenerator: new CryptoRefreshTokenGenerator(),
      refreshTokenHasher: new Sha256RefreshTokenHasher(),
      refreshTokenExpirationSeconds: JwtConfig.DEFAULT_REFRESH_TOKEN_EXPIRATION_SECONDS,
    });
    return createApp({ authService });
  }

  it('정규화된 이메일과 일치하는 원문 비밀번호로 로그인 시 200 OK와 JWT 응답을 반환한다 (AC11, AC12, AC20)', async () => {
    const app = buildApp();

    const response = await request(app).post('/api/v1/auth/login').send({
      email: '  MEMBER@Example.COM  ',
      rawPassword: 'Password1!',
    });

    expect(response.status).toBe(200);
    expect(response.body.tokenType).toBe('Bearer');
    expect(response.body.expiresInSeconds).toBe(1800);
    expect(typeof response.body.accessToken).toBe('string');
    expect(response.body.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(response.body.refreshTokenExpiresInSeconds).toBe(1_209_600);
    expect(tokenProvider.extractMemberId(response.body.accessToken as string)).toBe(1);
    expect(JSON.stringify(response.body)).not.toContain('Password1!');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('존재하지 않는 이메일과 비밀번호 불일치 요청은 동일한 401 오류 코드와 메시지를 반환한다 (AC13–AC15, AC21)', async () => {
    const app = buildApp();

    const missingEmailRes = await request(app).post('/api/v1/auth/login').send({
      email: 'nobody@example.com',
      rawPassword: 'Password1!',
    });

    const wrongPasswordRes = await request(app).post('/api/v1/auth/login').send({
      email: 'member@example.com',
      rawPassword: 'WrongPassword1!',
    });

    expect(missingEmailRes.status).toBe(401);
    expect(wrongPasswordRes.status).toBe(401);
    expect(missingEmailRes.body.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);
    expect(wrongPasswordRes.body.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);
    expect(missingEmailRes.body.message).toBe('이메일 또는 비밀번호가 일치하지 않습니다.');
    expect(missingEmailRes.body.message).toBe(wrongPasswordRes.body.message);
    expect(typeof missingEmailRes.body.timestamp).toBe('string');
    expect(typeof wrongPasswordRes.body.timestamp).toBe('string');
  });

  it.each([
    ['빈 이메일', { email: '   ', rawPassword: 'Password1!' }],
    ['빈 비밀번호', { email: 'member@example.com', rawPassword: '   ' }],
    ['필드 누락', { email: 'member@example.com' }],
  ])(
    '필수 로그인 필드가 비어 있으면 400 Bad Request를 반환한다 (%s, AC21)',
    async (_label, payload) => {
      const app = buildApp();

      const response = await request(app).post('/api/v1/auth/login').send(payload);

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('INVALID_INPUT');
      expect(typeof response.body.timestamp).toBe('string');
    },
  );
});
