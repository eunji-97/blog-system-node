import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { AuthException } from '../../../src/auth/domain/AuthException.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';

describe('JwtTokenProvider', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const otherSecret = 'fedcba9876543210fedcba9876543210';
  const baseTimeMs = Date.parse('2026-12-16T00:00:00.000Z');

  it('유효한 액세스 토큰을 HS256으로 발급하고 회원 식별자를 복원한다', () => {
    const config = JwtConfig.create(secret, 1800);
    const provider = new JwtTokenProvider(config, () => new Date(baseTimeMs));

    const token = provider.createAccessToken(42);
    const decodedHeader = JSON.parse(
      Buffer.from(token.split('.')[0] ?? '', 'base64url').toString('utf8'),
    ) as { alg?: string };

    expect(decodedHeader.alg).toBe('HS256');
    expect(provider.accessTokenExpirationSeconds).toBe(1800);
    expect(provider.extractMemberId(token)).toBe(42);
  });

  it.each([0, -5, 1.5, Number.NaN])(
    '유효하지 않은 회원 식별자로 토큰 발급 시 예외를 발생시킨다: %s',
    (invalidId) => {
      const provider = new JwtTokenProvider(JwtConfig.create(secret, 1800));

      expect(() => provider.createAccessToken(invalidId)).toThrow(
        '회원 식별자는 1 이상의 안전한 정수이어야 합니다.',
      );
    },
  );

  it('만료 시각이 지난 토큰을 EXPIRED_TOKEN으로 거절한다', () => {
    let currentTimeMs = baseTimeMs;
    const provider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(currentTimeMs),
    );

    const token = provider.createAccessToken(7);

    currentTimeMs = baseTimeMs + 1799 * 1000;
    expect(provider.extractMemberId(token)).toBe(7);

    currentTimeMs = baseTimeMs + 1800 * 1000;
    let caught: unknown;
    try {
      provider.extractMemberId(token);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AuthException);
    const authError = caught as AuthException;
    expect(authError.name).toBe('AuthException');
    expect(authError.errorCode).toBe(AuthErrorCode.EXPIRED_TOKEN);
    expect(authError.message).toBe('만료된 액세스 토큰입니다.');
  });

  it('다른 키로 서명되었거나 변조·손상된 토큰을 INVALID_TOKEN으로 거절한다', () => {
    const provider = new JwtTokenProvider(
      JwtConfig.create(secret, 1800),
      () => new Date(baseTimeMs),
    );
    const otherProvider = new JwtTokenProvider(
      JwtConfig.create(otherSecret, 1800),
      () => new Date(baseTimeMs),
    );

    const validToken = provider.createAccessToken(1);
    const tamperedToken = `${validToken.slice(0, -1)}${validToken.endsWith('a') ? 'b' : 'a'}`;
    const otherSignedToken = otherProvider.createAccessToken(1);
    const unsignedToken = jwt.sign({ sub: '1' }, '', { algorithm: 'none' });
    const nonNumericSubToken = jwt.sign({ sub: 'abc' }, secret, { algorithm: 'HS256' });
    const zeroSubToken = jwt.sign({ sub: '0' }, secret, { algorithm: 'HS256' });

    for (const badToken of [
      '',
      '   ',
      'not.a.jwt',
      tamperedToken,
      otherSignedToken,
      unsignedToken,
      nonNumericSubToken,
      zeroSubToken,
    ]) {
      expect(() => provider.extractMemberId(badToken)).toThrow(AuthException);
      try {
        provider.extractMemberId(badToken);
      } catch (error) {
        expect((error as AuthException).errorCode).toBe(AuthErrorCode.INVALID_TOKEN);
      }
    }
  });

  it('AuthException의 INVALID_CREDENTIALS 코드와 메시지를 생성한다', () => {
    const error = new AuthException(AuthErrorCode.INVALID_CREDENTIALS);

    expect(error.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);
    expect(error.message).toBe('이메일 또는 비밀번호가 일치하지 않습니다.');
  });
});
