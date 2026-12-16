import { describe, expect, it } from 'vitest';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';

describe('Nickname', () => {
  it('2자 이상 20자 이하의 완성형 한글과 숫자로 구성된 닉네임을 허용한다', () => {
    const minNickname = Nickname.create('가1');
    const maxNickname = Nickname.create('가'.repeat(20));

    expect(minNickname.value).toBe('가1');
    expect(minNickname.toString()).toBe('가1');
    expect(maxNickname.value.length).toBe(20);
  });

  it('닉네임 값 동등성을 비교한다', () => {
    const first = Nickname.create('블로그123');
    const second = Nickname.create('블로그123');
    const different = Nickname.create('블로그124');

    expect(first.equals(second)).toBe(true);
    expect(first.equals(different)).toBe(false);
  });

  it.each(['', '가', '1', '가'.repeat(21)])(
    '2자 미만이거나 20자를 초과하는 닉네임을 거절한다: %j',
    (raw) => {
      let caught: unknown;
      try {
        Nickname.create(raw);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(MemberDomainException);
      const domainError = caught as MemberDomainException;
      expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_NICKNAME);
      expect(domainError.message).toBe('닉네임 길이는 2자 이상 20자 이하이어야 합니다.');
    },
  );

  it.each([
    ['영문 포함', '한글a'],
    ['공백 포함', '한 글'],
    ['앞뒤 공백 포함', ' 한글'],
    ['특수문자 포함', '한글!'],
    ['한글 자음 단독', 'ㄱㄴ'],
    ['한글 모음 단독', 'ㅏㅓ'],
  ])('완성형 한글과 숫자 이외 문자가 포함된 닉네임을 거절한다 (%s)', (_reason, raw) => {
    let caught: unknown;
    try {
      Nickname.create(raw);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_NICKNAME);
    expect(domainError.message).toBe('닉네임은 완성형 한글과 숫자만 포함해야 합니다.');
  });
});
