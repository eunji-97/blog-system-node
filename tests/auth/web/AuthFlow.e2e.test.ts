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
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

describe('회원 가입 → 로그인 → 내 정보 조회 → 리프레시 토큰 수명주기 → 프로필·비밀번호 수정 전체 E2E 흐름 (AC1–AC46)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-17T00:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let passwordHasher: BcryptPasswordHasher;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
  });

  function buildFullApp() {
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
      refreshTokenHasher: new Sha256RefreshTokenHasher(),
      refreshTokenExpirationSeconds: JwtConfig.DEFAULT_REFRESH_TOKEN_EXPIRATION_SECONDS,
      clock: () => new Date(nowMs),
    });
    return createApp({ memberService, authService, tokenProvider });
  }

  it('가입 → 정규화 로그인 → 액세스 토큰 내 정보 조회 → 만료 후 거절까지 무세션으로 일관되게 동작한다', async () => {
    const app = buildFullApp();
    const rawPassword = 'StrongPassword1!';

    // 1. 미인증 상태에서 보호 경로 접근 차단 (AC17, AC20, AC21)
    const unauthRes = await request(app).get('/api/v1/members/me');
    expect(unauthRes.status).toBe(401);
    expect(unauthRes.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);
    expect(unauthRes.headers['set-cookie']).toBeUndefined();

    // 2. 회원 가입 (대문자·공백 포함 이메일 정규화, AC1–AC4, AC20)
    const registerRes = await request(app).post('/api/v1/members').send({
      email: '  E2E.Member@Example.COM  ',
      rawPassword,
      nickname: '통합테스트1',
    });
    expect(registerRes.status).toBe(201);
    expect(registerRes.body).toEqual({
      id: 1,
      email: 'e2e.member@example.com',
      nickname: '통합테스트1',
      profileImageUrl: null,
    });
    expect(JSON.stringify(registerRes.body)).not.toContain(rawPassword);
    expect(JSON.stringify(registerRes.body)).not.toContain('passwordHash');
    expect(registerRes.headers['set-cookie']).toBeUndefined();

    // 3. 동일 이메일(대소문자·공백 다름) 중복 가입 차단 (AC5)
    const dupRes = await request(app).post('/api/v1/members').send({
      email: 'e2e.member@example.com',
      rawPassword,
      nickname: '다른닉네임2',
    });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.code).toBe(MemberErrorCode.DUPLICATE_EMAIL);
    expect(dupRes.headers['set-cookie']).toBeUndefined();

    // 4. 잘못된 비밀번호 로그인 거절 vs 미등록 이메일 로그인 거절 동일 응답 (AC13–AC15)
    const wrongPwRes = await request(app).post('/api/v1/auth/login').send({
      email: 'e2e.member@example.com',
      rawPassword: 'WrongPassword1!',
    });
    const missingEmailRes = await request(app).post('/api/v1/auth/login').send({
      email: 'absent@example.com',
      rawPassword,
    });
    expect(wrongPwRes.status).toBe(401);
    expect(missingEmailRes.status).toBe(401);
    expect(wrongPwRes.body.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);
    expect(wrongPwRes.body.code).toBe(missingEmailRes.body.code);
    expect(wrongPwRes.body.message).toBe(missingEmailRes.body.message);
    expect(wrongPwRes.headers['set-cookie']).toBeUndefined();

    // 5. 정상 로그인 (대문자·공백 포함 이메일, AC11, AC12, AC20)
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: '  E2E.MEMBER@EXAMPLE.COM ',
      rawPassword,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.tokenType).toBe('Bearer');
    expect(loginRes.body.expiresInSeconds).toBe(1800);
    expect(typeof loginRes.body.accessToken).toBe('string');
    expect(JSON.stringify(loginRes.body)).not.toContain(rawPassword);
    expect(loginRes.headers['set-cookie']).toBeUndefined();

    const accessToken = loginRes.body.accessToken as string;

    // 6. 발급된 액세스 토큰으로 내 정보 조회 (AC16, AC19, AC20)
    const meRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body).toEqual({
      id: 1,
      email: 'e2e.member@example.com',
      nickname: '통합테스트1',
      profileImageUrl: null,
    });
    expect(JSON.stringify(meRes.body)).not.toContain(rawPassword);
    expect(JSON.stringify(meRes.body)).not.toContain('passwordHash');
    expect(meRes.headers['set-cookie']).toBeUndefined();

    // 7. 1,800초 경과 후 만료 토큰으로 내 정보 조회 차단 (AC18, AC20)
    nowMs = baseTimeMs + 1800 * 1000;
    const expiredRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(expiredRes.status).toBe(401);
    expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    expect(expiredRes.headers['set-cookie']).toBeUndefined();
  });

  it('가입 → 로그인 → 내 정보 조회 → 회전 재발급 → 신규 조회 → 재사용 탐지 → 최신 차단 → 재로그인 → 로그아웃 → 차단 10단계 무세션 E2E 흐름을 검증한다', async () => {
    const app = buildFullApp();
    const rawPassword = 'LifecyclePassword1!';
    const tokenHasher = new Sha256RefreshTokenHasher();

    // 1. 회원 가입 (AC1–AC4, AC20)
    const registerRes = await request(app).post('/api/v1/members').send({
      email: 'lifecycle@example.com',
      rawPassword,
      nickname: '수명주기1',
    });
    expect(registerRes.status).toBe(201);
    expect(registerRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(registerRes.body)).not.toContain(rawPassword);

    // 2. 로그인 (액세스 + 리프레시 토큰 발급, AC22, AC23, AC33)
    const loginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'lifecycle@example.com',
      rawPassword,
    });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.tokenType).toBe('Bearer');
    expect(loginRes.body.expiresInSeconds).toBe(1800);
    expect(loginRes.body.refreshTokenExpiresInSeconds).toBe(1_209_600);
    expect(loginRes.headers['set-cookie']).toBeUndefined();

    const firstAccessToken = loginRes.body.accessToken as string;
    const firstRefreshToken = loginRes.body.refreshToken as string;
    const firstRefreshHash = tokenHasher.hash(firstRefreshToken);
    expect(JSON.stringify(loginRes.body)).not.toContain(rawPassword);
    expect(JSON.stringify(loginRes.body)).not.toContain(firstRefreshHash.value);

    const savedInitialToken = await refreshTokenRepository.findByTokenHash(firstRefreshHash);
    expect(savedInitialToken).not.toBeNull();
    expect(savedInitialToken?.revoked).toBe(false);

    // 3. 초기 액세스 토큰으로 내 정보 조회 (AC16, AC20)
    const firstMeRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${firstAccessToken}`);
    expect(firstMeRes.status).toBe(200);
    expect(firstMeRes.body).toEqual({
      id: 1,
      email: 'lifecycle@example.com',
      nickname: '수명주기1',
      profileImageUrl: null,
    });
    expect(firstMeRes.headers['set-cookie']).toBeUndefined();

    // 4. 1,800초 경과 후 기존 액세스 토큰 만료 확인 및 리프레시 토큰 회전 재발급 (AC18, AC24, AC25)
    nowMs = baseTimeMs + 1800 * 1000;
    const expiredMeRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${firstAccessToken}`);
    expect(expiredMeRes.status).toBe(401);
    expect(expiredMeRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    expect(expiredMeRes.headers['set-cookie']).toBeUndefined();

    const refreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: firstRefreshToken,
    });
    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.tokenType).toBe('Bearer');
    expect(refreshRes.body.expiresInSeconds).toBe(1800);
    expect(refreshRes.body.refreshTokenExpiresInSeconds).toBe(1_209_600);
    expect(refreshRes.headers['set-cookie']).toBeUndefined();

    const rotatedAccessToken = refreshRes.body.accessToken as string;
    const rotatedRefreshToken = refreshRes.body.refreshToken as string;
    expect(rotatedAccessToken).not.toBe(firstAccessToken);
    expect(rotatedRefreshToken).not.toBe(firstRefreshToken);

    const rotatedRefreshHash = tokenHasher.hash(rotatedRefreshToken);
    expect(JSON.stringify(refreshRes.body)).not.toContain(rotatedRefreshHash.value);

    const revokedFirstRecord = await refreshTokenRepository.findByTokenHash(firstRefreshHash);
    const activeRotatedRecord = await refreshTokenRepository.findByTokenHash(rotatedRefreshHash);
    expect(revokedFirstRecord?.revoked).toBe(true);
    expect(activeRotatedRecord?.revoked).toBe(false);
    expect(activeRotatedRecord?.tokenFamily).toBe(revokedFirstRecord?.tokenFamily);

    // 5. 신규 액세스 토큰으로 내 정보 조회 성공 (AC16, AC24)
    const rotatedMeRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${rotatedAccessToken}`);
    expect(rotatedMeRes.status).toBe(200);
    expect(rotatedMeRes.body.email).toBe('lifecycle@example.com');
    expect(rotatedMeRes.headers['set-cookie']).toBeUndefined();

    // 6. 이미 폐기된 이전 리프레시 토큰 재사용 탐지 (AC26, AC33)
    const reuseRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: firstRefreshToken,
    });
    expect(reuseRes.status).toBe(401);
    expect(reuseRes.body.code).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
    expect(reuseRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(reuseRes.body)).not.toContain(firstRefreshToken);
    expect(JSON.stringify(reuseRes.body)).not.toContain(firstRefreshHash.value);

    // 7. 재사용 탐지로 TokenFamily 전체가 폐기되어 정상 최신 리프레시 토큰도 차단 (AC27, AC33)
    const blockedLatestRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: rotatedRefreshToken,
    });
    expect(blockedLatestRes.status).toBe(401);
    expect(blockedLatestRes.body.code).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
    expect(blockedLatestRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(blockedLatestRes.body)).not.toContain(rotatedRefreshToken);
    expect(JSON.stringify(blockedLatestRes.body)).not.toContain(rotatedRefreshHash.value);

    // 8. 정상 재로그인으로 신규 TokenFamily 발급 (AC22, AC23)
    nowMs = baseTimeMs + 1900 * 1000;
    const reloginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'lifecycle@example.com',
      rawPassword,
    });
    expect(reloginRes.status).toBe(200);
    expect(reloginRes.headers['set-cookie']).toBeUndefined();
    const reloginRefreshToken = reloginRes.body.refreshToken as string;
    const reloginRecord = await refreshTokenRepository.findByTokenHash(
      tokenHasher.hash(reloginRefreshToken),
    );
    expect(reloginRecord?.revoked).toBe(false);
    expect(reloginRecord?.tokenFamily).not.toBe(savedInitialToken?.tokenFamily);

    // 9. 로그아웃 (204 No Content) 및 중복 로그아웃 멱등성 (AC30, AC31, AC33)
    const logoutRes = await request(app).post('/api/v1/auth/logout').send({
      refreshToken: reloginRefreshToken,
    });
    expect(logoutRes.status).toBe(204);
    expect(logoutRes.text).toBe('');
    expect(logoutRes.headers['set-cookie']).toBeUndefined();

    const duplicateLogoutRes = await request(app).post('/api/v1/auth/logout').send({
      refreshToken: reloginRefreshToken,
    });
    expect(duplicateLogoutRes.status).toBe(204);
    expect(duplicateLogoutRes.headers['set-cookie']).toBeUndefined();

    // 10. 로그아웃 후 동일 리프레시 토큰 재발급 차단 (AC30, AC33)
    const afterLogoutRefreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: reloginRefreshToken,
    });
    expect(afterLogoutRefreshRes.status).toBe(401);
    expect(afterLogoutRefreshRes.body.code).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
    expect(afterLogoutRefreshRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(afterLogoutRefreshRes.body)).not.toContain(reloginRefreshToken);
  });

  it('가입 → 다중 기기 로그인(기기 A·B) → 닉네임 수정 → 내 정보 조회 → 비밀번호 수정 → 기기 A·B 리프레시 토큰 일괄 차단 → 이전 비밀번호 로그인 실패 → 신규 비밀번호 로그인 성공 무세션 E2E 흐름을 검증한다 (AC34–AC46)', async () => {
    const app = buildFullApp();
    const initialRawPassword = 'InitialPassword1!';
    const newRawPassword = 'UpdatedPassword2@';
    const otherRawPassword = 'OtherMemberPass3#';
    const tokenHasher = new Sha256RefreshTokenHasher();

    // 1. 회원 1·회원 2 가입 (AC1–AC4, AC20)
    const member1RegisterRes = await request(app).post('/api/v1/members').send({
      email: 'multidevice@example.com',
      rawPassword: initialRawPassword,
      nickname: '다중기기1',
    });
    expect(member1RegisterRes.status).toBe(201);
    expect(member1RegisterRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(member1RegisterRes.body)).not.toContain(initialRawPassword);
    expect(JSON.stringify(member1RegisterRes.body)).not.toContain('passwordHash');

    const member2RegisterRes = await request(app).post('/api/v1/members').send({
      email: 'other.member@example.com',
      rawPassword: otherRawPassword,
      nickname: '다른회원2',
    });
    expect(member2RegisterRes.status).toBe(201);
    expect(member2RegisterRes.headers['set-cookie']).toBeUndefined();

    // 2. 다중 기기 로그인: 회원 1 기기 A·B 로그인 및 회원 2 기기 C 로그인 (AC22, AC23, AC33)
    const deviceALoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'multidevice@example.com',
      rawPassword: initialRawPassword,
    });
    const deviceBLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'multidevice@example.com',
      rawPassword: initialRawPassword,
    });
    const otherMemberLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'other.member@example.com',
      rawPassword: otherRawPassword,
    });

    expect(deviceALoginRes.status).toBe(200);
    expect(deviceBLoginRes.status).toBe(200);
    expect(otherMemberLoginRes.status).toBe(200);
    expect(deviceALoginRes.headers['set-cookie']).toBeUndefined();
    expect(deviceBLoginRes.headers['set-cookie']).toBeUndefined();
    expect(otherMemberLoginRes.headers['set-cookie']).toBeUndefined();

    const accessTokenA = deviceALoginRes.body.accessToken as string;
    const refreshTokenA = deviceALoginRes.body.refreshToken as string;
    const accessTokenB = deviceBLoginRes.body.accessToken as string;
    const refreshTokenB = deviceBLoginRes.body.refreshToken as string;
    const otherRefreshToken = otherMemberLoginRes.body.refreshToken as string;

    const refreshHashA = tokenHasher.hash(refreshTokenA);
    const refreshHashB = tokenHasher.hash(refreshTokenB);
    const otherRefreshHash = tokenHasher.hash(otherRefreshToken);
    expect(JSON.stringify(deviceALoginRes.body)).not.toContain(initialRawPassword);
    expect(JSON.stringify(deviceALoginRes.body)).not.toContain(refreshHashA.value);
    expect(JSON.stringify(deviceBLoginRes.body)).not.toContain(initialRawPassword);
    expect(JSON.stringify(deviceBLoginRes.body)).not.toContain(refreshHashB.value);

    const recordA = await refreshTokenRepository.findByTokenHash(refreshHashA);
    const recordB = await refreshTokenRepository.findByTokenHash(refreshHashB);
    expect(recordA?.revoked).toBe(false);
    expect(recordB?.revoked).toBe(false);
    expect(recordA?.tokenFamily).not.toBe(recordB?.tokenFamily);

    // 3. 타 회원 닉네임 중복 수정 거절, 정상 닉네임 수정, 동일 닉네임 멱등 수정 (AC34–AC36, AC46)
    const duplicateNicknameRes = await request(app)
      .patch('/api/v1/members/me/nickname')
      .set('Authorization', `Bearer ${accessTokenA}`)
      .send({ nickname: '다른회원2' });
    expect(duplicateNicknameRes.status).toBe(409);
    expect(duplicateNicknameRes.body.code).toBe(MemberErrorCode.DUPLICATE_NICKNAME);
    expect(duplicateNicknameRes.headers['set-cookie']).toBeUndefined();

    const updateNicknameRes = await request(app)
      .patch('/api/v1/members/me/nickname')
      .set('Authorization', `Bearer ${accessTokenA}`)
      .send({ nickname: '변경된닉네임1' });
    expect(updateNicknameRes.status).toBe(200);
    expect(updateNicknameRes.body).toEqual({
      id: 1,
      email: 'multidevice@example.com',
      nickname: '변경된닉네임1',
      profileImageUrl: null,
    });
    expect(updateNicknameRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(updateNicknameRes.body)).not.toContain(initialRawPassword);
    expect(JSON.stringify(updateNicknameRes.body)).not.toContain('passwordHash');

    const idempotentNicknameRes = await request(app)
      .patch('/api/v1/members/me/nickname')
      .set('Authorization', `Bearer ${accessTokenA}`)
      .send({ nickname: '변경된닉네임1' });
    expect(idempotentNicknameRes.status).toBe(200);
    expect(idempotentNicknameRes.body.nickname).toBe('변경된닉네임1');
    expect(idempotentNicknameRes.headers['set-cookie']).toBeUndefined();

    // 4. 기기 B 액세스 토큰으로 내 정보 조회 시 수정된 닉네임 반영 확인 (AC16, AC34, AC46)
    const meAfterNicknameRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${accessTokenB}`);
    expect(meAfterNicknameRes.status).toBe(200);
    expect(meAfterNicknameRes.body).toEqual({
      id: 1,
      email: 'multidevice@example.com',
      nickname: '변경된닉네임1',
      profileImageUrl: null,
    });
    expect(meAfterNicknameRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(meAfterNicknameRes.body)).not.toContain(initialRawPassword);
    expect(JSON.stringify(meAfterNicknameRes.body)).not.toContain('passwordHash');

    // 5. 비밀번호 수정 실패 경로(현재 비밀번호 불일치·동일 비밀번호) 후 정상 비밀번호 수정 (AC39, AC41, AC42, AC46)
    const wrongCurrentPwRes = await request(app)
      .patch('/api/v1/members/me/password')
      .set('Authorization', `Bearer ${accessTokenA}`)
      .send({
        currentRawPassword: 'WrongCurrent1!',
        newRawPassword,
      });
    expect(wrongCurrentPwRes.status).toBe(400);
    expect(wrongCurrentPwRes.body.code).toBe(MemberErrorCode.INVALID_CURRENT_PASSWORD);
    expect(wrongCurrentPwRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(wrongCurrentPwRes.body)).not.toContain('WrongCurrent1!');
    expect(JSON.stringify(wrongCurrentPwRes.body)).not.toContain(newRawPassword);

    const samePwRes = await request(app)
      .patch('/api/v1/members/me/password')
      .set('Authorization', `Bearer ${accessTokenA}`)
      .send({
        currentRawPassword: initialRawPassword,
        newRawPassword: initialRawPassword,
      });
    expect(samePwRes.status).toBe(400);
    expect(samePwRes.body.code).toBe(MemberErrorCode.SAME_AS_CURRENT_PASSWORD);
    expect(samePwRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(samePwRes.body)).not.toContain(initialRawPassword);

    const changePasswordRes = await request(app)
      .patch('/api/v1/members/me/password')
      .set('Authorization', `Bearer ${accessTokenA}`)
      .send({
        currentRawPassword: initialRawPassword,
        newRawPassword,
      });
    expect(changePasswordRes.status).toBe(204);
    expect(changePasswordRes.text).toBe('');
    expect(changePasswordRes.headers['set-cookie']).toBeUndefined();

    // 6. 회원 1의 기기 A·B 리프레시 토큰 모두 일괄 폐기 및 차단, 타 회원(회원 2) 토큰은 유지 (AC40, AC46)
    expect((await refreshTokenRepository.findByTokenHash(refreshHashA))?.revoked).toBe(true);
    expect((await refreshTokenRepository.findByTokenHash(refreshHashB))?.revoked).toBe(true);
    expect((await refreshTokenRepository.findByTokenHash(otherRefreshHash))?.revoked).toBe(false);

    const deviceARefreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: refreshTokenA,
    });
    expect(deviceARefreshRes.status).toBe(401);
    expect(deviceARefreshRes.body.code).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
    expect(deviceARefreshRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(deviceARefreshRes.body)).not.toContain(refreshTokenA);
    expect(JSON.stringify(deviceARefreshRes.body)).not.toContain(refreshHashA.value);

    const deviceBRefreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: refreshTokenB,
    });
    expect(deviceBRefreshRes.status).toBe(401);
    expect(deviceBRefreshRes.body.code).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
    expect(deviceBRefreshRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(deviceBRefreshRes.body)).not.toContain(refreshTokenB);
    expect(JSON.stringify(deviceBRefreshRes.body)).not.toContain(refreshHashB.value);

    const otherMemberRefreshRes = await request(app).post('/api/v1/auth/refresh').send({
      refreshToken: otherRefreshToken,
    });
    expect(otherMemberRefreshRes.status).toBe(200);
    expect(otherMemberRefreshRes.headers['set-cookie']).toBeUndefined();

    // 7. 이전 원문 비밀번호 로그인 실패 (AC39, AC46)
    const previousPasswordLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'multidevice@example.com',
      rawPassword: initialRawPassword,
    });
    expect(previousPasswordLoginRes.status).toBe(401);
    expect(previousPasswordLoginRes.body.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);
    expect(previousPasswordLoginRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(previousPasswordLoginRes.body)).not.toContain(initialRawPassword);

    // 8. 신규 원문 비밀번호 로그인 성공 및 새 액세스 토큰으로 내 정보 조회 확인 (AC39, AC46)
    nowMs = baseTimeMs + 60 * 1000;
    const newPasswordLoginRes = await request(app).post('/api/v1/auth/login').send({
      email: 'multidevice@example.com',
      rawPassword: newRawPassword,
    });
    expect(newPasswordLoginRes.status).toBe(200);
    expect(newPasswordLoginRes.body.tokenType).toBe('Bearer');
    expect(newPasswordLoginRes.body.expiresInSeconds).toBe(1800);
    expect(newPasswordLoginRes.body.refreshTokenExpiresInSeconds).toBe(1_209_600);
    expect(newPasswordLoginRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(newPasswordLoginRes.body)).not.toContain(newRawPassword);
    expect(JSON.stringify(newPasswordLoginRes.body)).not.toContain('passwordHash');

    const freshAccessToken = newPasswordLoginRes.body.accessToken as string;
    const freshRefreshToken = newPasswordLoginRes.body.refreshToken as string;
    const freshRefreshHash = tokenHasher.hash(freshRefreshToken);
    expect(JSON.stringify(newPasswordLoginRes.body)).not.toContain(freshRefreshHash.value);

    const finalMeRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${freshAccessToken}`);
    expect(finalMeRes.status).toBe(200);
    expect(finalMeRes.body).toEqual({
      id: 1,
      email: 'multidevice@example.com',
      nickname: '변경된닉네임1',
      profileImageUrl: null,
    });
    expect(finalMeRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(finalMeRes.body)).not.toContain(newRawPassword);
    expect(JSON.stringify(finalMeRes.body)).not.toContain('passwordHash');
  });
});
