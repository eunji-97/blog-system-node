import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../src/auth/application/AuthService.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { AuthException } from '../../../src/auth/domain/AuthException.js';
import { type PasswordHasher } from '../../../src/auth/domain/PasswordHasher.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { type MemberRepository } from '../../../src/member/domain/MemberRepository.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { type RawPassword } from '../../../src/member/domain/RawPassword.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

const stubPasswordHasher: PasswordHasher = {
  hash: (raw: RawPassword) => Promise.resolve(PasswordHash.create(`hashed:${raw.value}`)),
  matches: (raw: string, passwordHash: PasswordHash) =>
    Promise.resolve(passwordHash.value === `hashed:${raw}`),
};

describe('AuthService.login', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  let memberRepository: InMemoryMemberRepository;
  let tokenProvider: JwtTokenProvider;
  let authService: AuthService;

  beforeEach(async () => {
    memberRepository = new InMemoryMemberRepository();
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800));
    authService = new AuthService(memberRepository, stubPasswordHasher, tokenProvider);

    await memberRepository.save(
      Member.register(
        Email.create('member@example.com'),
        PasswordHash.create('hashed:Password1!'),
        Nickname.create('회원하나'),
      ),
    );
  });

  it('대문자·공백이 포함된 이메일과 일치하는 비밀번호로 로그인 시 Bearer 토큰을 발급한다 (AC11, AC12)', async () => {
    const result = await authService.login('  MEMBER@EXAMPLE.COM  ', 'Password1!');

    expect(result.tokenType).toBe('Bearer');
    expect(result.expiresInSeconds).toBe(1800);
    expect(tokenProvider.extractMemberId(result.accessToken)).toBe(1);
  });

  it('미등록 이메일과 비밀번호 불일치는 동일한 INVALID_CREDENTIALS 예외를 반환한다 (AC13–AC15)', async () => {
    let missingEmailError: unknown;
    try {
      await authService.login('unknown@example.com', 'Password1!');
    } catch (error) {
      missingEmailError = error;
    }

    let wrongPasswordError: unknown;
    try {
      await authService.login('member@example.com', 'WrongPass1!');
    } catch (error) {
      wrongPasswordError = error;
    }

    expect(missingEmailError).toBeInstanceOf(AuthException);
    expect(wrongPasswordError).toBeInstanceOf(AuthException);

    const first = missingEmailError as AuthException;
    const second = wrongPasswordError as AuthException;
    expect(first.errorCode).toBe(AuthErrorCode.INVALID_CREDENTIALS);
    expect(second.errorCode).toBe(AuthErrorCode.INVALID_CREDENTIALS);
    expect(first.code).toBe(second.code);
    expect(first.message).toBe(second.message);
  });

  it('공백만 있는 비밀번호로 로그인 시도 시 저장소와 해셔를 호출하지 않고 INVALID_CREDENTIALS를 반환한다', async () => {
    const findByEmailSpy = vi.spyOn(memberRepository, 'findByEmail');
    const matchesSpy = vi.spyOn(stubPasswordHasher, 'matches');

    await expect(authService.login('member@example.com', '   ')).rejects.toMatchObject({
      name: 'AuthException',
      errorCode: AuthErrorCode.INVALID_CREDENTIALS,
    });

    expect(findByEmailSpy).not.toHaveBeenCalled();
    expect(matchesSpy).not.toHaveBeenCalled();
  });

  it('잘못된 이메일 형식으로 로그인 시도 시 저장소를 호출하지 않고 INVALID_CREDENTIALS를 반환한다', async () => {
    const findByEmailSpy = vi.spyOn(memberRepository, 'findByEmail');

    await expect(authService.login('not-an-email', 'Password1!')).rejects.toMatchObject({
      name: 'AuthException',
      errorCode: AuthErrorCode.INVALID_CREDENTIALS,
    });

    expect(findByEmailSpy).not.toHaveBeenCalled();
  });

  it('저장소가 id가 없는 회원을 반환하면 INVALID_CREDENTIALS로 거절한다', async () => {
    const unsavedMember = Member.register(
      Email.create('member@example.com'),
      PasswordHash.create('hashed:Password1!'),
      Nickname.create('회원하나'),
    );
    const brokenRepository: MemberRepository = {
      save: () => Promise.resolve(unsavedMember),
      existsByEmail: () => Promise.resolve(true),
      existsByNickname: () => Promise.resolve(true),
      findByEmail: () => Promise.resolve(unsavedMember),
      findById: () => Promise.resolve(unsavedMember),
    };
    const service = new AuthService(brokenRepository, stubPasswordHasher, tokenProvider);

    await expect(service.login('member@example.com', 'Password1!')).rejects.toMatchObject({
      errorCode: AuthErrorCode.INVALID_CREDENTIALS,
    });
  });
});
