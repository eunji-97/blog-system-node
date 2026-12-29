import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { RefreshTokenRevocationEventListener } from '../../../src/auth/application/RefreshTokenRevocationEventListener.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { BcryptPasswordHasher } from '../../../src/auth/infrastructure/BcryptPasswordHasher.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

describe('GET /api/v1/members/me (내 정보 조회 API)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-16T00:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let passwordHasher: BcryptPasswordHasher;
  let tokenProvider: JwtTokenProvider;
  let memberService: MemberService;

  beforeEach(async () => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
    memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      new RefreshTokenRevocationEventListener(new InMemoryRefreshTokenRepository()),
    );

    await memberService.register('  Me@Example.COM ', 'Password1!', '내정보회원1');
  });

  function buildApp() {
    return createApp({ memberService, tokenProvider });
  }

  it('유효한 Bearer 액세스 토큰으로 내 정보를 조회하고 비밀번호·해시·세션 쿠키를 노출하지 않는다 (AC16, AC19, AC20)', async () => {
    const app = buildApp();
    const accessToken = tokenProvider.createAccessToken(1);

    const response = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      id: 1,
      email: 'me@example.com',
      nickname: '내정보회원1',
      profileImageUrl: null,
    });
    expect(JSON.stringify(response.body)).not.toContain('Password1!');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('Authorization 헤더가 누락되면 401 AUTHENTICATION_REQUIRED를 반환한다 (AC17, AC21)', async () => {
    const app = buildApp();

    const response = await request(app).get('/api/v1/members/me');

    expect(response.status).toBe(401);
    expect(response.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);
    expect(response.body.message).toBe('인증이 필요합니다.');
    expect(typeof response.body.timestamp).toBe('string');
  });

  it.each(['Basic dXNlcjpwYXNz', 'Bearer', 'invalid-prefix token'])(
    'Bearer 형식이 아닌 Authorization 헤더를 401 INVALID_TOKEN으로 거절한다 (%s, AC17)',
    async (headerValue) => {
      const app = buildApp();

      const response = await request(app)
        .get('/api/v1/members/me')
        .set('Authorization', headerValue);

      expect(response.status).toBe(401);
      expect(response.body.code).toBe(AuthErrorCode.INVALID_TOKEN);
      expect(typeof response.body.timestamp).toBe('string');
    },
  );

  it('서명이 변조된 토큰으로 요청 시 401 INVALID_TOKEN을 반환한다 (AC18, AC21)', async () => {
    const app = buildApp();
    const token = tokenProvider.createAccessToken(1);
    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;

    const response = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${tampered}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe(AuthErrorCode.INVALID_TOKEN);
    expect(response.body.message).toBe('유효하지 않은 액세스 토큰입니다.');
  });

  it('만료된 액세스 토큰으로 요청 시 401 EXPIRED_TOKEN을 반환한다 (AC18, AC21)', async () => {
    const app = buildApp();
    const token = tokenProvider.createAccessToken(1);
    nowMs = baseTimeMs + 1800 * 1000;

    const response = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    expect(response.body.message).toBe('만료된 액세스 토큰입니다.');
  });

  it('유효한 토큰이지만 저장소에 회원이 없으면 404 MEMBER_NOT_FOUND를 반환한다 (AC21)', async () => {
    const app = buildApp();
    const tokenForAbsentMember = tokenProvider.createAccessToken(999);

    const response = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${tokenForAbsentMember}`);

    expect(response.status).toBe(404);
    expect(response.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);
    expect(response.body.message).toBe('회원을 찾을 수 없습니다.');
  });
});
