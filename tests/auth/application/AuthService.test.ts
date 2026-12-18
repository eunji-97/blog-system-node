import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../src/auth/application/AuthService.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { AuthException } from '../../../src/auth/domain/AuthException.js';
import { type PasswordHasher } from '../../../src/auth/domain/PasswordHasher.js';
import { CryptoRefreshTokenGenerator } from '../../../src/auth/infrastructure/CryptoRefreshTokenGenerator.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { Sha256RefreshTokenHasher } from '../../../src/auth/infrastructure/Sha256RefreshTokenHasher.js';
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

describe('AuthService', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-17T00:00:00.000Z');
  const refreshExpirationSeconds = 1_209_600;
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let refreshTokenGenerator: CryptoRefreshTokenGenerator;
  let refreshTokenHasher: Sha256RefreshTokenHasher;
  let tokenProvider: JwtTokenProvider;
  let authService: AuthService;

  beforeEach(async () => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    refreshTokenGenerator = new CryptoRefreshTokenGenerator();
    refreshTokenHasher = new Sha256RefreshTokenHasher();
    tokenProvider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800, refreshExpirationSeconds),
      () => new Date(nowMs),
    );
    authService = new AuthService({
      memberRepository,
      passwordHasher: stubPasswordHasher,
      tokenProvider,
      refreshTokenRepository,
      refreshTokenGenerator,
      refreshTokenHasher,
      refreshTokenExpirationSeconds: refreshExpirationSeconds,
      clock: () => new Date(nowMs),
    });

    await memberRepository.save(
      Member.register(
        Email.create('member@example.com'),
        PasswordHash.create('hashed:Password1!'),
        Nickname.create('회원하나'),
      ),
    );
  });

  describe('login', () => {
    it('로그인 성공 시 액세스 토큰과 리프레시 토큰을 발급하고 SHA-256 해시와 만료 시각을 저장한다 (AC11, AC12, AC22, AC23)', async () => {
      const result = await authService.login('  MEMBER@EXAMPLE.COM  ', 'Password1!');

      expect(result.tokenType).toBe('Bearer');
      expect(result.expiresInSeconds).toBe(1800);
      expect(result.refreshTokenExpiresInSeconds).toBe(refreshExpirationSeconds);
      expect(result.refreshToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(tokenProvider.extractMemberId(result.accessToken)).toBe(1);

      const stored = await refreshTokenRepository.findByTokenHash(
        refreshTokenHasher.hash(result.refreshToken),
      );
      expect(stored).not.toBeNull();
      expect(stored?.memberId).toBe(1);
      expect(stored?.revoked).toBe(false);
      expect(stored?.issuedAt.getTime()).toBe(baseTimeMs);
      expect(stored?.expiresAt.getTime()).toBe(baseTimeMs + refreshExpirationSeconds * 1000);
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
        findActiveById: () => Promise.resolve(unsavedMember),
        findAllByIds: () => Promise.resolve([unsavedMember]),
      };
      const service = new AuthService({
        memberRepository: brokenRepository,
        passwordHasher: stubPasswordHasher,
        tokenProvider,
        refreshTokenRepository,
        refreshTokenGenerator,
        refreshTokenHasher,
        refreshTokenExpirationSeconds: refreshExpirationSeconds,
      });

      await expect(service.login('member@example.com', 'Password1!')).rejects.toMatchObject({
        errorCode: AuthErrorCode.INVALID_CREDENTIALS,
      });
    });
  });

  describe('refresh', () => {
    it('유효한 리프레시 토큰으로 재발급 시 기존 토큰을 폐기하고 동일 패밀리의 신규 토큰을 회전 발급한다 (AC24, AC25)', async () => {
      const loginResult = await authService.login('member@example.com', 'Password1!');
      const originalHash = refreshTokenHasher.hash(loginResult.refreshToken);
      const originalRecord = await refreshTokenRepository.findByTokenHash(originalHash);

      nowMs = baseTimeMs + 60 * 1000;
      const refreshed = await authService.refresh(loginResult.refreshToken);

      expect(refreshed.tokenType).toBe('Bearer');
      expect(refreshed.expiresInSeconds).toBe(1800);
      expect(refreshed.refreshTokenExpiresInSeconds).toBe(refreshExpirationSeconds);
      expect(refreshed.refreshToken).not.toBe(loginResult.refreshToken);
      expect(tokenProvider.extractMemberId(refreshed.accessToken)).toBe(1);

      const oldAfter = await refreshTokenRepository.findByTokenHash(originalHash);
      const newAfter = await refreshTokenRepository.findByTokenHash(
        refreshTokenHasher.hash(refreshed.refreshToken),
      );
      expect(oldAfter?.revoked).toBe(true);
      expect(newAfter?.revoked).toBe(false);
      expect(newAfter?.tokenFamily).toBe(originalRecord?.tokenFamily);
      expect(newAfter?.issuedAt.getTime()).toBe(nowMs);
      expect(newAfter?.expiresAt.getTime()).toBe(nowMs + refreshExpirationSeconds * 1000);
    });

    it('폐기된 리프레시 토큰 재사용 시 동일 패밀리 전체를 폐기하고 최신 토큰도 차단하며 다른 패밀리는 유지한다 (AC26, AC27)', async () => {
      const deviceALogin = await authService.login('member@example.com', 'Password1!');
      const deviceBLogin = await authService.login('member@example.com', 'Password1!');
      const deviceARefreshed = await authService.refresh(deviceALogin.refreshToken);
      const findActiveByIdSpy = vi.spyOn(memberRepository, 'findActiveById');

      await expect(authService.refresh(deviceALogin.refreshToken)).rejects.toMatchObject({
        errorCode: AuthErrorCode.REUSED_REFRESH_TOKEN,
      });
      expect(findActiveByIdSpy).not.toHaveBeenCalled();

      await expect(authService.refresh(deviceARefreshed.refreshToken)).rejects.toMatchObject({
        errorCode: AuthErrorCode.REUSED_REFRESH_TOKEN,
      });

      const deviceBRefreshed = await authService.refresh(deviceBLogin.refreshToken);
      expect(tokenProvider.extractMemberId(deviceBRefreshed.accessToken)).toBe(1);
    });

    it('만료 시각이 지난 리프레시 토큰으로 재발급 요청 시 EXPIRED_REFRESH_TOKEN을 던진다 (AC28)', async () => {
      const loginResult = await authService.login('member@example.com', 'Password1!');

      nowMs = baseTimeMs + refreshExpirationSeconds * 1000;
      await expect(authService.refresh(loginResult.refreshToken)).rejects.toMatchObject({
        errorCode: AuthErrorCode.EXPIRED_REFRESH_TOKEN,
      });
    });

    it('존재하지 않는 리프레시 토큰으로 재발급 요청 시 INVALID_REFRESH_TOKEN을 던진다 (AC29)', async () => {
      await expect(authService.refresh('non-existent-refresh-token')).rejects.toMatchObject({
        errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
      });
    });

    it('토큰은 유효하지만 회원이 존재하지 않으면 패밀리를 폐기하고 INVALID_REFRESH_TOKEN을 던진다', async () => {
      const loginResult = await authService.login('member@example.com', 'Password1!');
      memberRepository.clear();

      await expect(authService.refresh(loginResult.refreshToken)).rejects.toMatchObject({
        errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
      });

      const stored = await refreshTokenRepository.findByTokenHash(
        refreshTokenHasher.hash(loginResult.refreshToken),
      );
      expect(stored?.revoked).toBe(true);
    });

    it('탈퇴한 회원은 기존 이메일 로그인(INVALID_CREDENTIALS)과 리프레시 재발급(INVALID_REFRESH_TOKEN)이 모두 차단된다 (AC82, AC83)', async () => {
      const loginResult = await authService.login('member@example.com', 'Password1!');
      const member = await memberRepository.findByEmail(Email.create('member@example.com'));
      if (member === null) {
        throw new Error('member must exist');
      }
      member.withdraw(new Date('2026-12-18T06:00:00.000Z'));
      await memberRepository.save(member);

      await expect(authService.login('member@example.com', 'Password1!')).rejects.toMatchObject({
        errorCode: AuthErrorCode.INVALID_CREDENTIALS,
      });

      await expect(authService.refresh(loginResult.refreshToken)).rejects.toMatchObject({
        errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
      });
      const stored = await refreshTokenRepository.findByTokenHash(
        refreshTokenHasher.hash(loginResult.refreshToken),
      );
      expect(stored?.revoked).toBe(true);
    });
  });

  describe('logout', () => {
    it('유효한 리프레시 토큰으로 로그아웃 시 해당 패밀리 전체를 폐기하고 이후 재발급을 차단한다 (AC30)', async () => {
      const loginResult = await authService.login('member@example.com', 'Password1!');
      const rotated = await authService.refresh(loginResult.refreshToken);

      await authService.logout(rotated.refreshToken);

      const stored = await refreshTokenRepository.findByTokenHash(
        refreshTokenHasher.hash(rotated.refreshToken),
      );
      expect(stored?.revoked).toBe(true);
      await expect(authService.refresh(rotated.refreshToken)).rejects.toMatchObject({
        errorCode: AuthErrorCode.REUSED_REFRESH_TOKEN,
      });
    });

    it('이미 폐기된 리프레시 토큰으로 로그아웃해도 멱등하게 성공한다 (AC31)', async () => {
      const loginResult = await authService.login('member@example.com', 'Password1!');
      await authService.logout(loginResult.refreshToken);

      await expect(authService.logout(loginResult.refreshToken)).resolves.toBeUndefined();
    });

    it('존재하지 않는 리프레시 토큰으로 로그아웃 요청 시 INVALID_REFRESH_TOKEN을 던진다 (AC32)', async () => {
      await expect(authService.logout('non-existent-refresh-token')).rejects.toMatchObject({
        errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
      });
    });
  });
});
