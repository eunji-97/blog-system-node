import { describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { AuthException } from '../../../src/auth/domain/AuthException.js';
import { Sha256RefreshTokenHasher } from '../../../src/auth/infrastructure/Sha256RefreshTokenHasher.js';

describe('Sha256RefreshTokenHasher', () => {
  it('원문 문자열을 표준 64자 소문자 16진수 SHA-256 RefreshTokenHash로 결정적 변환한다', () => {
    const hasher = new Sha256RefreshTokenHasher();

    const first = hasher.hash('abc');
    const second = hasher.hash('abc');

    expect(first.value).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(first.equals(second)).toBe(true);
    expect(hasher.hash('abcd').equals(first)).toBe(false);
  });

  it.each(['', '   ', '\t\n'])(
    '빈 문자열 또는 공백만 있는 입력을 INVALID_REFRESH_TOKEN으로 거절한다: %j',
    (raw) => {
      const hasher = new Sha256RefreshTokenHasher();

      let caught: unknown;
      try {
        hasher.hash(raw);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(AuthException);
      expect((caught as AuthException).errorCode).toBe(AuthErrorCode.INVALID_REFRESH_TOKEN);
    },
  );
});
