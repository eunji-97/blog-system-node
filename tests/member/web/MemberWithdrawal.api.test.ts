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
import { CommonErrorCode } from '../../../src/common/exception/CommonErrorCode.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

describe('DELETE /api/v1/members/me (회원 탈퇴 API, AC77–AC88)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-18T06:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let passwordHasher: BcryptPasswordHasher;
  let memberService: MemberService;
  let authService: AuthService;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    const revocationListener = new RefreshTokenRevocationEventListener(refreshTokenRepository);
    memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      revocationListener,
      revocationListener,
      () => new Date(nowMs),
    );
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
    authService = new AuthService({
      memberRepository,
      passwordHasher,
      tokenProvider,
      refreshTokenRepository,
      refreshTokenGenerator: new CryptoRefreshTokenGenerator(),
      refreshTokenHasher: new Sha256RefreshTokenHasher(),
      refreshTokenExpirationSeconds: JwtConfig.DEFAULT_REFRESH_TOKEN_EXPIRATION_SECONDS,
      clock: () => new Date(nowMs),
    });
  });

  function buildApp() {
    return createApp({ memberService, authService, tokenProvider });
  }

  it('유효한 토큰과 올바른 현재 비밀번호로 탈퇴하면 204를 반환하고 비식별화·전 기기 토큰 폐기·재가입 허용을 보장한다 (AC77, AC82–AC84, AC86, AC88)', async () => {
    const app = buildApp();
    const rawPassword = 'StrongPassword1!';
    const created = await memberService.register('leave@example.com', rawPassword, '탈퇴회원1');

    const deviceA = await authService.login('leave@example.com', rawPassword);
    const deviceB = await authService.login('leave@example.com', rawPassword);

    const withdrawRes = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', `Bearer ${deviceA.accessToken}`)
      .send({ currentRawPassword: rawPassword });

    expect(withdrawRes.status).toBe(204);
    expect(withdrawRes.text).toBe('');
    expect(withdrawRes.headers['set-cookie']).toBeUndefined();

    const stored = await memberRepository.findById(created.id);
    expect(stored?.isWithdrawn()).toBe(true);
    expect(stored?.email).toBeNull();
    expect(stored?.nickname).toBeNull();
    expect(stored?.passwordHash).toBeNull();
    expect(stored?.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');

    // 모든 기기 리프레시 토큰 재발급 차단 (AC82)
    for (const token of [deviceA.refreshToken, deviceB.refreshToken]) {
      const refreshRes = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: token });
      expect(refreshRes.status).toBe(401);
      expect(refreshRes.headers['set-cookie']).toBeUndefined();
    }

    // 기존 이메일·비밀번호 로그인 차단 (AC83)
    const loginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'leave@example.com', rawPassword });
    expect(loginRes.status).toBe(401);
    expect(loginRes.body.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);

    // 잔여 액세스 토큰으로 보호된 회원 API 호출 시 모두 404 MEMBER_NOT_FOUND 차단 (AC81, AC84)
    const meRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${deviceA.accessToken}`);
    expect(meRes.status).toBe(404);
    expect(meRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

    const nicknameRes = await request(app)
      .patch('/api/v1/members/me/nickname')
      .set('Authorization', `Bearer ${deviceA.accessToken}`)
      .send({ nickname: '새닉네임2' });
    expect(nicknameRes.status).toBe(404);
    expect(nicknameRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

    const passwordRes = await request(app)
      .patch('/api/v1/members/me/password')
      .set('Authorization', `Bearer ${deviceA.accessToken}`)
      .send({ currentRawPassword: rawPassword, newRawPassword: 'NextPassword2@' });
    expect(passwordRes.status).toBe(404);
    expect(passwordRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

    const secondWithdrawRes = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', `Bearer ${deviceA.accessToken}`)
      .send({ currentRawPassword: rawPassword });
    expect(secondWithdrawRes.status).toBe(404);
    expect(secondWithdrawRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

    // 동일 이메일·닉네임으로 신규 재가입 성공 (AC86)
    const rejoinRes = await request(app).post('/api/v1/members').send({
      email: 'leave@example.com',
      rawPassword: 'RejoinPassword2@',
      nickname: '탈퇴회원1',
    });
    expect(rejoinRes.status).toBe(201);
    expect(rejoinRes.body.id).not.toBe(created.id);
    expect(rejoinRes.body.email).toBe('leave@example.com');
    expect(rejoinRes.body.nickname).toBe('탈퇴회원1');
    expect(JSON.stringify(rejoinRes.body)).not.toContain('RejoinPassword2@');
    expect(JSON.stringify(rejoinRes.body)).not.toContain('passwordHash');
  });

  it.each([
    { label: '본문 누락', body: {} },
    { label: '빈 문자열', body: { currentRawPassword: '' } },
    { label: '공백 문자열', body: { currentRawPassword: '   ' } },
    { label: '문자열 외 타입', body: { currentRawPassword: 12345 } },
  ])(
    '유효하지 않은 탈퇴 요청 본문($label)을 400 INVALID_INPUT으로 거절한다 (AC78)',
    async ({ body }) => {
      const app = buildApp();
      const created = await memberService.register(
        'bad@example.com',
        'StrongPassword1!',
        '입력회원1',
      );
      const accessToken = tokenProvider.createAccessToken(created.id);

      const res = await request(app)
        .delete('/api/v1/members/me')
        .set('Authorization', `Bearer ${accessToken}`)
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe(CommonErrorCode.INVALID_INPUT);
      expect(res.headers['set-cookie']).toBeUndefined();
      expect((await memberRepository.findActiveById(created.id))?.isActive()).toBe(true);
    },
  );

  it('현재 비밀번호가 일치하지 않으면 400 INVALID_CURRENT_PASSWORD로 거절하고 회원 상태를 유지한다 (AC79, AC88)', async () => {
    const app = buildApp();
    const rawPassword = 'StrongPassword1!';
    const wrongPassword = 'WrongPassword9!';
    const created = await memberService.register(
      'mismatch@example.com',
      rawPassword,
      '불일치회원1',
    );
    const accessToken = tokenProvider.createAccessToken(created.id);

    const res = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ currentRawPassword: wrongPassword });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe(MemberErrorCode.INVALID_CURRENT_PASSWORD);
    expect(JSON.stringify(res.body)).not.toContain(rawPassword);
    expect(JSON.stringify(res.body)).not.toContain(wrongPassword);
    expect((await memberRepository.findActiveById(created.id))?.isActive()).toBe(true);
  });

  it('미인증·무효·만료 토큰은 401로, 미존재 회원은 404 MEMBER_NOT_FOUND로 거절한다 (AC80, AC81)', async () => {
    const app = buildApp();

    const noAuthRes = await request(app)
      .delete('/api/v1/members/me')
      .send({ currentRawPassword: 'StrongPassword1!' });
    expect(noAuthRes.status).toBe(401);

    const invalidTokenRes = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', 'Bearer invalid.jwt.token')
      .send({ currentRawPassword: 'StrongPassword1!' });
    expect(invalidTokenRes.status).toBe(401);

    const expiredToken = tokenProvider.createAccessToken(1);
    nowMs = baseTimeMs + 1801 * 1000;
    const expiredRes = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .send({ currentRawPassword: 'StrongPassword1!' });
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);

    const missingMemberToken = tokenProvider.createAccessToken(999);
    const missingRes = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', `Bearer ${missingMemberToken}`)
      .send({ currentRawPassword: 'StrongPassword1!' });
    expect(missingRes.status).toBe(404);
    expect(missingRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);
  });
});
