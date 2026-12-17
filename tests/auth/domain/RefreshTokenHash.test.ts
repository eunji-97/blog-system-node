import { describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { AuthException } from '../../../src/auth/domain/AuthException.js';
import { RefreshTokenHash } from '../../../src/auth/domain/RefreshTokenHash.js';

describe('RefreshTokenHash', () => {
  const validHex = '0123456789abcdef'.repeat(4);

  it('64자 소문자 16진수 SHA-256 해시를 허용하고 동등성을 비교한다', () => {
    const first = RefreshTokenHash.create(validHex);
    const second = RefreshTokenHash.create(validHex);
    const other = RefreshTokenHash.create('fedcba9876543210'.repeat(4));

    expect(first.value).toBe(validHex);
    expect(first.value.length).toBe(RefreshTokenHash.LENGTH);
    expect(first.equals(second)).toBe(true);
    expect(first.equals(other)).toBe(false);
  });

  it('toString과 JSON 직렬화에서 해시 원문을 마스킹한다', () => {
    const hash = RefreshTokenHash.create(validHex);

    expect(hash.toString()).toBe('RefreshTokenHash[****]');
    expect(hash.toString()).not.toContain(validHex);
    expect(JSON.stringify({ tokenHash: hash })).toBe('{"tokenHash":"RefreshTokenHash[****]"}');
    expect(JSON.stringify({ tokenHash: hash })).not.toContain(validHex);
  });

  it.each([
    ['빈 문자열', ''],
    ['공백 문자열', ' '.repeat(64)],
    ['63자', 'a'.repeat(63)],
    ['65자', 'a'.repeat(65)],
    ['대문자 16진수 포함', `${'a'.repeat(63)}A`],
    ['비16진수 문자 포함', `${'a'.repeat(63)}g`],
    ['앞뒤 공백 포함', ` ${'a'.repeat(64)} `],
  ])(
    '유효하지 않은 SHA-256 해시 문자열을 INVALID_REFRESH_TOKEN으로 거절한다 (%s)',
    (_label, raw) => {
      let caught: unknown;
      try {
        RefreshTokenHash.create(raw);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(AuthException);
      const authError = caught as AuthException;
      expect(authError.errorCode).toBe(AuthErrorCode.INVALID_REFRESH_TOKEN);
      expect(authError.message).toBe('유효하지 않은 리프레시 토큰입니다.');
    },
  );

  it('만료 및 재사용 탐지 AuthException의 기본 메시지를 제공한다', () => {
    expect(new AuthException(AuthErrorCode.EXPIRED_REFRESH_TOKEN).message).toBe(
      '만료된 리프레시 토큰입니다.',
    );
    expect(new AuthException(AuthErrorCode.REUSED_REFRESH_TOKEN).message).toBe(
      '이미 사용된 리프레시 토큰이 재사용되었습니다.',
    );
  });
});
