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

describe('회원 프로필 수정 API (닉네임·비밀번호)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-17T00:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let passwordHasher: BcryptPasswordHasher;
  let memberService: MemberService;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      new RefreshTokenRevocationEventListener(refreshTokenRepository),
    );
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
  });

  function buildApp() {
    const authService = new AuthService({
      memberRepository,
      passwordHasher,
      tokenProvider,
      refreshTokenRepository,
      refreshTokenGenerator: new CryptoRefreshTokenGenerator(),
      refreshTokenHasher: new Sha256RefreshTokenHasher(),
      refreshTokenExpirationSeconds: JwtConfig.DEFAULT_REFRESH_TOKEN_EXPIRATION_SECONDS,
      clock: () => new Date(nowMs),
    });
    return createApp({ memberService, authService, tokenProvider });
  }

  describe('PATCH /api/v1/members/me/nickname', () => {
    it('유효한 토큰과 신규 닉네임으로 수정하면 200 OK를 반환하고 내 정보 조회에도 반영된다 (AC34, AC46)', async () => {
      const app = buildApp();
      const rawPassword = 'StrongPassword1!';
      const created = await memberService.register('profile@example.com', rawPassword, '기존닉1');
      const accessToken = tokenProvider.createAccessToken(created.id);

      const patchRes = await request(app)
        .patch('/api/v1/members/me/nickname')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ nickname: '새닉네임2' });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body).toEqual({
        id: created.id,
        email: 'profile@example.com',
        nickname: '새닉네임2',
        profileImageUrl: null,
      });
      expect(patchRes.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(patchRes.body)).not.toContain(rawPassword);
      expect(JSON.stringify(patchRes.body)).not.toContain('passwordHash');

      const meRes = await request(app)
        .get('/api/v1/members/me')
        .set('Authorization', `Bearer ${accessToken}`);
      expect(meRes.status).toBe(200);
      expect(meRes.body.nickname).toBe('새닉네임2');
    });

    it('현재 본인 닉네임과 동일한 값으로 수정 요청하면 200 OK를 멱등하게 반환한다 (AC35, AC46)', async () => {
      const app = buildApp();
      const created = await memberService.register(
        'same@example.com',
        'StrongPassword1!',
        '그대로닉',
      );
      const accessToken = tokenProvider.createAccessToken(created.id);

      const res = await request(app)
        .patch('/api/v1/members/me/nickname')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ nickname: '그대로닉' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: created.id,
        email: 'same@example.com',
        nickname: '그대로닉',
        profileImageUrl: null,
      });
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('다른 회원이 이미 사용 중인 닉네임으로 수정하면 409 DUPLICATE_NICKNAME을 반환한다 (AC36)', async () => {
      const app = buildApp();
      const first = await memberService.register('one@example.com', 'StrongPassword1!', '회원하나');
      await memberService.register('two@example.com', 'StrongPassword1!', '회원둘');
      const accessToken = tokenProvider.createAccessToken(first.id);

      const res = await request(app)
        .patch('/api/v1/members/me/nickname')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ nickname: '회원둘' });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe(MemberErrorCode.DUPLICATE_NICKNAME);
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it.each([
      { label: '빈 문자열', body: { nickname: '' } },
      { label: '필드 누락', body: {} },
      { label: '1자 닉네임', body: { nickname: '한' } },
      { label: '21자 닉네임', body: { nickname: '가'.repeat(21) } },
      { label: '영문 포함', body: { nickname: '한글abc' } },
      { label: '단독 자모 포함', body: { nickname: 'ㄱㄴㄷ' } },
      { label: '공백 포함', body: { nickname: '한글 닉' } },
    ])(
      '유효하지 않은 닉네임 수정 요청을 400 Bad Request로 거절한다 ($label, AC37)',
      async ({ body }) => {
        const app = buildApp();
        const created = await memberService.register(
          'valid@example.com',
          'StrongPassword1!',
          '유효회원',
        );
        const accessToken = tokenProvider.createAccessToken(created.id);

        const res = await request(app)
          .patch('/api/v1/members/me/nickname')
          .set('Authorization', `Bearer ${accessToken}`)
          .send(body);

        expect(res.status).toBe(400);
        expect(res.body.code).toBe(CommonErrorCode.INVALID_INPUT);
        expect(res.headers['set-cookie']).toBeUndefined();
      },
    );

    it('미인증·무효·만료 토큰은 401로, 미존재 회원은 404로 거절한다 (AC38)', async () => {
      const app = buildApp();

      const noAuthRes = await request(app)
        .patch('/api/v1/members/me/nickname')
        .send({ nickname: '새닉네임1' });
      expect(noAuthRes.status).toBe(401);
      expect(noAuthRes.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);

      const invalidTokenRes = await request(app)
        .patch('/api/v1/members/me/nickname')
        .set('Authorization', 'Bearer invalid.jwt.token')
        .send({ nickname: '새닉네임1' });
      expect(invalidTokenRes.status).toBe(401);
      expect(invalidTokenRes.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

      const tokenForMissing = tokenProvider.createAccessToken(999);
      const notFoundRes = await request(app)
        .patch('/api/v1/members/me/nickname')
        .set('Authorization', `Bearer ${tokenForMissing}`)
        .send({ nickname: '새닉네임1' });
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

      nowMs = baseTimeMs + 1800 * 1000;
      const expiredRes = await request(app)
        .patch('/api/v1/members/me/nickname')
        .set('Authorization', `Bearer ${tokenForMissing}`)
        .send({ nickname: '새닉네임1' });
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    });
  });

  describe('PATCH /api/v1/members/me/password', () => {
    it('비밀번호 수정 성공 시 204를 반환하고 다중 기기 리프레시 토큰을 일괄 폐기하며 신 비밀번호로만 로그인된다 (AC39, AC40, AC46)', async () => {
      const app = buildApp();
      const oldPassword = 'OldPassword1!';
      const newPassword = 'NewPassword2@';
      await memberService.register('pwchange@example.com', oldPassword, '비번변경1');

      const deviceALogin = await request(app).post('/api/v1/auth/login').send({
        email: 'pwchange@example.com',
        rawPassword: oldPassword,
      });
      const deviceBLogin = await request(app).post('/api/v1/auth/login').send({
        email: 'pwchange@example.com',
        rawPassword: oldPassword,
      });
      const accessTokenA = deviceALogin.body.accessToken as string;
      const refreshTokenA = deviceALogin.body.refreshToken as string;
      const refreshTokenB = deviceBLogin.body.refreshToken as string;

      const patchRes = await request(app)
        .patch('/api/v1/members/me/password')
        .set('Authorization', `Bearer ${accessTokenA}`)
        .send({ currentRawPassword: oldPassword, newRawPassword: newPassword });

      expect(patchRes.status).toBe(204);
      expect(patchRes.text).toBe('');
      expect(patchRes.headers['set-cookie']).toBeUndefined();

      const refreshARes = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: refreshTokenA });
      const refreshBRes = await request(app)
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: refreshTokenB });
      expect(refreshARes.status).toBe(401);
      expect(refreshBRes.status).toBe(401);

      const oldLoginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'pwchange@example.com',
        rawPassword: oldPassword,
      });
      expect(oldLoginRes.status).toBe(401);
      expect(oldLoginRes.body.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);

      const newLoginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'pwchange@example.com',
        rawPassword: newPassword,
      });
      expect(newLoginRes.status).toBe(200);
      expect(newLoginRes.headers['set-cookie']).toBeUndefined();
    });

    it('현재 비밀번호가 불일치하면 400 INVALID_CURRENT_PASSWORD로 거절하고 기존 토큰을 유지한다 (AC41, AC46)', async () => {
      const app = buildApp();
      const currentPassword = 'CurrentPassword1!';
      await memberService.register('wrongcur@example.com', currentPassword, '현재오류1');

      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'wrongcur@example.com',
        rawPassword: currentPassword,
      });
      const accessToken = loginRes.body.accessToken as string;
      const refreshToken = loginRes.body.refreshToken as string;

      const patchRes = await request(app)
        .patch('/api/v1/members/me/password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ currentRawPassword: 'WrongPassword1!', newRawPassword: 'NewPassword2@' });

      expect(patchRes.status).toBe(400);
      expect(patchRes.body.code).toBe(MemberErrorCode.INVALID_CURRENT_PASSWORD);
      expect(patchRes.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(patchRes.body)).not.toContain('WrongPassword1!');
      expect(JSON.stringify(patchRes.body)).not.toContain('NewPassword2@');

      const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
      expect(refreshRes.status).toBe(200);
    });

    it('신규 비밀번호가 현재 비밀번호와 동일하면 400 SAME_AS_CURRENT_PASSWORD로 거절하고 기존 토큰을 유지한다 (AC42, AC46)', async () => {
      const app = buildApp();
      const currentPassword = 'SamePassword1!';
      await memberService.register('samecur@example.com', currentPassword, '동일오류1');

      const loginRes = await request(app).post('/api/v1/auth/login').send({
        email: 'samecur@example.com',
        rawPassword: currentPassword,
      });
      const accessToken = loginRes.body.accessToken as string;
      const refreshToken = loginRes.body.refreshToken as string;

      const patchRes = await request(app)
        .patch('/api/v1/members/me/password')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ currentRawPassword: currentPassword, newRawPassword: currentPassword });

      expect(patchRes.status).toBe(400);
      expect(patchRes.body.code).toBe(MemberErrorCode.SAME_AS_CURRENT_PASSWORD);
      expect(patchRes.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(patchRes.body)).not.toContain(currentPassword);

      const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
      expect(refreshRes.status).toBe(200);
    });

    it.each([
      {
        label: '현재 비밀번호 빈 문자열',
        body: { currentRawPassword: '', newRawPassword: 'NewPassword2@' },
      },
      {
        label: '현재 비밀번호 공백',
        body: { currentRawPassword: '   ', newRawPassword: 'NewPassword2@' },
      },
      {
        label: '신규 비밀번호 빈 문자열',
        body: { currentRawPassword: 'OldPassword1!', newRawPassword: '' },
      },
      {
        label: '신규 비밀번호 공백 8자',
        body: { currentRawPassword: 'OldPassword1!', newRawPassword: '        ' },
      },
      {
        label: '신규 비밀번호 7자',
        body: { currentRawPassword: 'OldPassword1!', newRawPassword: 'New1!ab' },
      },
      {
        label: '신규 비밀번호 73자',
        body: {
          currentRawPassword: 'OldPassword1!',
          newRawPassword: `Aa1!${'a'.repeat(69)}`,
        },
      },
      {
        label: '대문자 누락',
        body: { currentRawPassword: 'OldPassword1!', newRawPassword: 'newpassword2@' },
      },
      {
        label: '소문자 누락',
        body: { currentRawPassword: 'OldPassword1!', newRawPassword: 'NEWPASSWORD2@' },
      },
      {
        label: '숫자 누락',
        body: { currentRawPassword: 'OldPassword1!', newRawPassword: 'NewPassword@@' },
      },
      {
        label: '특수문자 누락',
        body: { currentRawPassword: 'OldPassword1!', newRawPassword: 'NewPassword22' },
      },
    ])(
      '유효하지 않은 비밀번호 수정 요청을 400 Bad Request로 거절한다 ($label, AC43, AC44)',
      async ({ body }) => {
        const app = buildApp();
        const created = await memberService.register(
          'policy@example.com',
          'OldPassword1!',
          '정책회원1',
        );
        const accessToken = tokenProvider.createAccessToken(created.id);

        const res = await request(app)
          .patch('/api/v1/members/me/password')
          .set('Authorization', `Bearer ${accessToken}`)
          .send(body);

        expect(res.status).toBe(400);
        expect(res.headers['set-cookie']).toBeUndefined();
      },
    );

    it('미인증·무효·만료 토큰은 401로, 미존재 회원은 404로 거절한다 (AC45)', async () => {
      const app = buildApp();
      const validBody = {
        currentRawPassword: 'OldPassword1!',
        newRawPassword: 'NewPassword2@',
      };

      const noAuthRes = await request(app).patch('/api/v1/members/me/password').send(validBody);
      expect(noAuthRes.status).toBe(401);
      expect(noAuthRes.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);

      const invalidTokenRes = await request(app)
        .patch('/api/v1/members/me/password')
        .set('Authorization', 'Bearer invalid.jwt.token')
        .send(validBody);
      expect(invalidTokenRes.status).toBe(401);
      expect(invalidTokenRes.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

      const tokenForMissing = tokenProvider.createAccessToken(999);
      const notFoundRes = await request(app)
        .patch('/api/v1/members/me/password')
        .set('Authorization', `Bearer ${tokenForMissing}`)
        .send(validBody);
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

      nowMs = baseTimeMs + 1800 * 1000;
      const expiredRes = await request(app)
        .patch('/api/v1/members/me/password')
        .set('Authorization', `Bearer ${tokenForMissing}`)
        .send(validBody);
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    });
  });
});
