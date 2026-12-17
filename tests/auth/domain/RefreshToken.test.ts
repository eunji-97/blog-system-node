import { describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { AuthException } from '../../../src/auth/domain/AuthException.js';
import { RefreshToken } from '../../../src/auth/domain/RefreshToken.js';
import { RefreshTokenHash } from '../../../src/auth/domain/RefreshTokenHash.js';

describe('RefreshToken', () => {
  const hash1 = RefreshTokenHash.create('a'.repeat(64));
  const hash2 = RefreshTokenHash.create('b'.repeat(64));
  const issuedAt = new Date('2026-12-17T00:00:00.000Z');
  const expiresAt = new Date('2026-12-31T00:00:00.000Z');

  it('신규 발급 시 UUID 토큰 패밀리를 생성하고 미폐기 상태를 유지한다', () => {
    const first = RefreshToken.issue(1, hash1, issuedAt, expiresAt);
    const second = RefreshToken.issue(1, hash2, issuedAt, expiresAt);

    expect(first.id).toBeNull();
    expect(first.memberId).toBe(1);
    expect(first.tokenHash.equals(hash1)).toBe(true);
    expect(first.tokenFamily).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(first.tokenFamily).not.toBe(second.tokenFamily);
    expect(first.revoked).toBe(false);
    expect(first.issuedAt.getTime()).toBe(issuedAt.getTime());
    expect(first.expiresAt.getTime()).toBe(expiresAt.getTime());
  });

  it('회전 시 기존 토큰을 폐기하고 동일 토큰 패밀리를 계승한 신규 토큰을 반환한다', () => {
    const original = RefreshToken.issue(10, hash1, issuedAt, expiresAt);
    const nextIssuedAt = new Date('2026-12-18T00:00:00.000Z');
    const nextExpiresAt = new Date('2027-01-01T00:00:00.000Z');

    const rotated = original.rotate(hash2, nextIssuedAt, nextExpiresAt);

    expect(original.revoked).toBe(true);
    expect(rotated.id).toBeNull();
    expect(rotated.memberId).toBe(10);
    expect(rotated.tokenHash.equals(hash2)).toBe(true);
    expect(rotated.tokenFamily).toBe(original.tokenFamily);
    expect(rotated.revoked).toBe(false);
  });

  it('이미 폐기된 토큰을 회전하려 하면 REUSED_REFRESH_TOKEN 예외를 던진다', () => {
    const token = RefreshToken.issue(10, hash1, issuedAt, expiresAt);
    token.revoke();

    let caught: unknown;
    try {
      token.rotate(
        hash2,
        new Date('2026-12-18T00:00:00.000Z'),
        new Date('2027-01-01T00:00:00.000Z'),
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(AuthException);
    expect((caught as AuthException).errorCode).toBe(AuthErrorCode.REUSED_REFRESH_TOKEN);
  });

  it('만료 시각과 현재 시각의 경계를 정확하게 판정한다', () => {
    const token = RefreshToken.issue(1, hash1, issuedAt, expiresAt);

    expect(token.isExpired(new Date(expiresAt.getTime() - 1))).toBe(false);
    expect(token.isExpired(new Date(expiresAt.getTime()))).toBe(true);
    expect(token.isExpired(new Date(expiresAt.getTime() + 1000))).toBe(true);
  });

  it('유효하지 않은 식별자, 패밀리, 만료 시각을 거절한다', () => {
    expect(() => RefreshToken.issue(0, hash1, issuedAt, expiresAt)).toThrow(
      '회원 식별자는 1 이상의 안전한 정수이어야 합니다.',
    );
    expect(() => RefreshToken.issue(1.5, hash1, issuedAt, expiresAt)).toThrow(
      '회원 식별자는 1 이상의 안전한 정수이어야 합니다.',
    );
    expect(() => RefreshToken.issue(1, hash1, issuedAt, issuedAt)).toThrow(
      '만료 시각은 발급 시각 이후여야 합니다.',
    );
    expect(() =>
      RefreshToken.issue(1, hash1, issuedAt, new Date(issuedAt.getTime() - 1000)),
    ).toThrow('만료 시각은 발급 시각 이후여야 합니다.');
    expect(() => RefreshToken.issue(1, hash1, new Date('invalid'), expiresAt)).toThrow(
      '만료 시각은 발급 시각 이후여야 합니다.',
    );
    expect(() => RefreshToken.issue(1, hash1, issuedAt, new Date('invalid'))).toThrow(
      '만료 시각은 발급 시각 이후여야 합니다.',
    );

    expect(() =>
      RefreshToken.reconstitute(0, 1, hash1, 'family-1', issuedAt, expiresAt, false),
    ).toThrow('리프레시 토큰 식별자는 1 이상의 안전한 정수이어야 합니다.');
    expect(() =>
      RefreshToken.reconstitute(1.2, 1, hash1, 'family-1', issuedAt, expiresAt, false),
    ).toThrow('리프레시 토큰 식별자는 1 이상의 안전한 정수이어야 합니다.');
    expect(() => RefreshToken.reconstitute(1, 1, hash1, '   ', issuedAt, expiresAt, false)).toThrow(
      '토큰 패밀리는 비어 있을 수 없습니다.',
    );
    expect(() =>
      RefreshToken.reconstitute(1, 0, hash1, 'family-1', issuedAt, expiresAt, false),
    ).toThrow('회원 식별자는 1 이상의 안전한 정수이어야 합니다.');
    expect(() =>
      RefreshToken.reconstitute(1, 1, hash1, 'family-1', expiresAt, issuedAt, false),
    ).toThrow('만료 시각은 발급 시각 이후여야 합니다.');

    const activeToken = RefreshToken.issue(1, hash1, issuedAt, expiresAt);
    expect(() => activeToken.rotate(hash2, expiresAt, issuedAt)).toThrow(
      '만료 시각은 발급 시각 이후여야 합니다.',
    );
  });

  it('toString과 JSON 직렬화에서 리프레시 토큰 해시를 제외한다', () => {
    const token = RefreshToken.reconstitute(
      5,
      10,
      hash1,
      '11111111-1111-4111-8111-111111111111',
      issuedAt,
      expiresAt,
      false,
    );

    const text = token.toString();
    const json = JSON.stringify(token);

    expect(text).toBe(
      'RefreshToken(id=5, memberId=10, tokenFamily=11111111-1111-4111-8111-111111111111, issuedAt=2026-12-17T00:00:00.000Z, expiresAt=2026-12-31T00:00:00.000Z, revoked=false)',
    );
    expect(text).not.toContain(hash1.value);
    expect(json).toBe(
      '{"id":5,"memberId":10,"tokenFamily":"11111111-1111-4111-8111-111111111111","issuedAt":"2026-12-17T00:00:00.000Z","expiresAt":"2026-12-31T00:00:00.000Z","revoked":false}',
    );
    expect(json).not.toContain(hash1.value);
    expect(json).not.toContain('tokenHash');
  });
});
