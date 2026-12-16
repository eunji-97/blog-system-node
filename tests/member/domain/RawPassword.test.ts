import { describe, expect, it } from 'vitest';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { RawPassword } from '../../../src/member/domain/RawPassword.js';

describe('RawPassword', () => {
  it('8자 이상 72자 이하이며 대문자·소문자·숫자·특수문자를 모두 포함한 원문 비밀번호를 허용한다', () => {
    const minLengthRaw = 'Aa1!aaaa';
    const maxLengthRaw = `Aa1!${'a'.repeat(RawPassword.MAX_LENGTH - 4)}`;

    const minPassword = RawPassword.create(minLengthRaw);
    const maxPassword = RawPassword.create(maxLengthRaw);

    expect(minPassword.value).toBe(minLengthRaw);
    expect(maxPassword.value).toBe(maxLengthRaw);
    expect(maxPassword.value.length).toBe(72);
  });

  it('toString과 JSON 직렬화에서 원문 비밀번호를 마스킹한다', () => {
    const secret = 'StrongPass1!';
    const rawPassword = RawPassword.create(secret);

    expect(rawPassword.toString()).toBe('RawPassword[****]');
    expect(rawPassword.toString()).not.toContain(secret);
    expect(JSON.stringify({ rawPassword })).toBe('{"rawPassword":"RawPassword[****]"}');
    expect(JSON.stringify({ rawPassword })).not.toContain(secret);
  });

  it.each(['', 'Aa1!aaa', `Aa1!${'a'.repeat(69)}`])(
    '8자 미만이거나 72자를 초과하는 원문 비밀번호를 거절한다',
    (raw) => {
      let caught: unknown;
      try {
        RawPassword.create(raw);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(MemberDomainException);
      const domainError = caught as MemberDomainException;
      expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_RAW_PASSWORD);
      expect(domainError.message).toBe('원문 비밀번호 길이는 8자 이상 72자 이하이어야 합니다.');
    },
  );

  it.each([
    ['대문자 누락', 'lowercase1!'],
    ['소문자 누락', 'UPPERCASE1!'],
    ['숫자 누락', 'NoDigits!!'],
    ['특수문자 누락', 'NoSpecial12'],
    ['공백만 있고 특수문자 누락', 'NoSpecial 12'],
  ])('필수 문자 조합이 누락된 원문 비밀번호를 거절한다 (%s)', (_reason, raw) => {
    let caught: unknown;
    try {
      RawPassword.create(raw);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_RAW_PASSWORD);
    expect(domainError.message).toBe(
      '원문 비밀번호는 영문 대문자, 영문 소문자, 숫자, 특수문자를 각각 최소 1자 이상 포함해야 합니다.',
    );
  });
});
