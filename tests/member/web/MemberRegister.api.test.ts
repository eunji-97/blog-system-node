import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { RefreshTokenRevocationEventListener } from '../../../src/auth/application/RefreshTokenRevocationEventListener.js';
import { BcryptPasswordHasher } from '../../../src/auth/infrastructure/BcryptPasswordHasher.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { Email } from '../../../src/member/domain/Email.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

describe('POST /api/v1/members (회원 가입 API)', () => {
  let memberRepository: InMemoryMemberRepository;
  let passwordHasher: BcryptPasswordHasher;

  beforeEach(() => {
    memberRepository = new InMemoryMemberRepository();
    passwordHasher = new BcryptPasswordHasher(4);
  });

  function buildApp() {
    const memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
      new RefreshTokenRevocationEventListener(new InMemoryRefreshTokenRepository()),
    );
    return createApp({ memberService });
  }

  it('유효한 요청 시 201 Created와 정규화된 회원 정보를 반환하고 비밀번호 해시를 저장한다 (AC1–AC4, AC20)', async () => {
    const app = buildApp();

    const response = await request(app).post('/api/v1/members').send({
      email: '  Blog.Member@Example.COM  ',
      rawPassword: 'Password1!',
      nickname: '블로그회원1',
    });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: 1,
      email: 'blog.member@example.com',
      nickname: '블로그회원1',
      profileImageUrl: null,
    });
    expect(JSON.stringify(response.body)).not.toContain('Password1!');
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
    expect(response.headers['set-cookie']).toBeUndefined();

    const stored = await memberRepository.findByEmail(Email.create('blog.member@example.com'));
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash?.value).not.toBe('Password1!');
    expect(
      stored?.passwordHash !== null &&
        stored?.passwordHash !== undefined &&
        (await passwordHasher.matches('Password1!', stored.passwordHash)),
    ).toBe(true);
  });

  it('정규화 결과 중복 이메일 요청을 409 Conflict로 거절한다 (AC5, AC21)', async () => {
    const app = buildApp();

    await request(app).post('/api/v1/members').send({
      email: 'dup@example.com',
      rawPassword: 'Password1!',
      nickname: '회원하나',
    });

    const response = await request(app).post('/api/v1/members').send({
      email: '  DUP@EXAMPLE.COM ',
      rawPassword: 'Password1!',
      nickname: '회원둘',
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe(MemberErrorCode.DUPLICATE_EMAIL);
    expect(response.body.message).toBe('이미 등록된 이메일입니다.');
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('중복 닉네임 요청을 409 Conflict로 거절한다 (AC6, AC21)', async () => {
    const app = buildApp();

    await request(app).post('/api/v1/members').send({
      email: 'first@example.com',
      rawPassword: 'Password1!',
      nickname: '같은닉네임',
    });

    const response = await request(app).post('/api/v1/members').send({
      email: 'second@example.com',
      rawPassword: 'Password1!',
      nickname: '같은닉네임',
    });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe(MemberErrorCode.DUPLICATE_NICKNAME);
    expect(response.body.message).toBe('이미 등록된 닉네임입니다.');
    expect(typeof response.body.timestamp).toBe('string');
  });

  it.each([
    ['빈 이메일', { email: '   ', rawPassword: 'Password1!', nickname: '회원하나' }],
    [
      '잘못된 이메일 형식',
      { email: 'invalid-email', rawPassword: 'Password1!', nickname: '회원하나' },
    ],
    [
      '254자 초과 이메일',
      { email: `${'a'.repeat(243)}@example.com`, rawPassword: 'Password1!', nickname: '회원하나' },
    ],
    ['7자 원문 비밀번호', { email: 'a@example.com', rawPassword: 'Aa1!aaa', nickname: '회원하나' }],
    [
      '73자 원문 비밀번호',
      { email: 'a@example.com', rawPassword: `Aa1!${'a'.repeat(69)}`, nickname: '회원하나' },
    ],
    [
      '대문자 누락 비밀번호',
      { email: 'a@example.com', rawPassword: 'password1!', nickname: '회원하나' },
    ],
    [
      '소문자 누락 비밀번호',
      { email: 'a@example.com', rawPassword: 'PASSWORD1!', nickname: '회원하나' },
    ],
    [
      '숫자 누락 비밀번호',
      { email: 'a@example.com', rawPassword: 'Password!!', nickname: '회원하나' },
    ],
    [
      '특수문자 누락 비밀번호',
      { email: 'a@example.com', rawPassword: 'Password12', nickname: '회원하나' },
    ],
    ['1자 닉네임', { email: 'a@example.com', rawPassword: 'Password1!', nickname: '가' }],
    [
      '21자 닉네임',
      { email: 'a@example.com', rawPassword: 'Password1!', nickname: '가'.repeat(21) },
    ],
    ['영문 포함 닉네임', { email: 'a@example.com', rawPassword: 'Password1!', nickname: '한글a' }],
    ['단독 자모 닉네임', { email: 'a@example.com', rawPassword: 'Password1!', nickname: 'ㄱㄴㄷ' }],
    ['공백 포함 닉네임', { email: 'a@example.com', rawPassword: 'Password1!', nickname: '한 글' }],
  ])('유효하지 않은 입력을 400 Bad Request로 거절한다 (%s, AC7–AC10)', async (_label, payload) => {
    const app = buildApp();

    const response = await request(app).post('/api/v1/members').send(payload);

    expect(response.status).toBe(400);
    expect(typeof response.body.code).toBe('string');
    expect(typeof response.body.message).toBe('string');
    expect(typeof response.body.timestamp).toBe('string');
  });
});
