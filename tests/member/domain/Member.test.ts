import { describe, expect, it } from 'vitest';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';

describe('Member', () => {
  const email = Email.create('Member@Example.com');
  const hashText = '$2b$10$secretBcryptHashMustNeverBeExposed1234567890';
  const passwordHash = PasswordHash.create(hashText);
  const nickname = Nickname.create('블로그회원1');

  it('신규 회원 생성 시 id는 null이며 이메일·비밀번호 해시·닉네임을 보관한다', () => {
    const member = Member.register(email, passwordHash, nickname);

    expect(member.id).toBeNull();
    expect(member.email.value).toBe('member@example.com');
    expect(member.passwordHash.value).toBe(hashText);
    expect(member.nickname.value).toBe('블로그회원1');
  });

  it('영속성 복원 시 1 이상의 정수 식별자를 유지한다', () => {
    const member = Member.reconstitute(1, email, passwordHash, nickname);

    expect(member.id).toBe(1);
    expect(member.email.equals(email)).toBe(true);
    expect(member.passwordHash.equals(passwordHash)).toBe(true);
    expect(member.nickname.equals(nickname)).toBe(true);
  });

  it.each([0, -1, 1.5, Number.NaN])(
    '유효하지 않은 회원 식별자로 복원 시 예외를 발생시킨다: %s',
    (invalidId) => {
      let caught: unknown;
      try {
        Member.reconstitute(invalidId, email, passwordHash, nickname);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(MemberDomainException);
      const domainError = caught as MemberDomainException;
      expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_MEMBER_ID);
      expect(domainError.message).toBe('회원 식별자는 1 이상의 정수이어야 합니다.');
    },
  );

  it('toString과 JSON 직렬화 결과에 비밀번호 해시를 포함하지 않는다', () => {
    const member = Member.reconstitute(42, email, passwordHash, nickname);

    const text = member.toString();
    const json = JSON.stringify(member);

    expect(text).toBe('Member(id=42, email=member@example.com, nickname=블로그회원1)');
    expect(text).not.toContain(hashText);
    expect(json).toBe('{"id":42,"email":"member@example.com","nickname":"블로그회원1"}');
    expect(json).not.toContain(hashText);
    expect(json).not.toContain('passwordHash');
  });
});
