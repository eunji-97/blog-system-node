import { describe, expect, it } from 'vitest';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';

describe('PasswordHash', () => {
  it('비어 있지 않은 해시 문자열을 허용하고 동등성을 비교한다', () => {
    const hashText = '$2b$10$abcdefghijklmnopqrstuv1234567890123456789012345678901';
    const first = PasswordHash.create(hashText);
    const second = PasswordHash.create(hashText);
    const different = PasswordHash.create('$2b$10$differenthashvalue');

    expect(first.value).toBe(hashText);
    expect(first.equals(second)).toBe(true);
    expect(first.equals(different)).toBe(false);
  });

  it('toString과 JSON 직렬화에서 비밀번호 해시 원문을 마스킹한다', () => {
    const hashText = '$2b$10$secretHashValueShouldNeverAppearInLogs';
    const passwordHash = PasswordHash.create(hashText);

    expect(passwordHash.toString()).toBe('PasswordHash[****]');
    expect(passwordHash.toString()).not.toContain(hashText);
    expect(JSON.stringify({ passwordHash })).toBe('{"passwordHash":"PasswordHash[****]"}');
    expect(JSON.stringify({ passwordHash })).not.toContain(hashText);
  });

  it.each(['', '   ', '\t\n'])('빈 문자열 또는 공백만 있는 해시를 거절한다: %j', (raw) => {
    let caught: unknown;
    try {
      PasswordHash.create(raw);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.name).toBe('MemberDomainException');
    expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_PASSWORD_HASH);
    expect(domainError.message).toBe('비밀번호 해시는 비어 있을 수 없습니다.');
  });
});
