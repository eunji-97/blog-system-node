import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { AuthService } from '../../../src/auth/application/AuthService.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { BcryptPasswordHasher } from '../../../src/auth/infrastructure/BcryptPasswordHasher.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

describe('회원 가입 → 로그인 → 내 정보 조회 전체 E2E 흐름 (AC1–AC21)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-17T00:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let passwordHasher: BcryptPasswordHasher;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
  });

  function buildFullApp() {
    const memberService = new MemberService(memberRepository, passwordHasher);
    const authService = new AuthService(memberRepository, passwordHasher, tokenProvider);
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
});
