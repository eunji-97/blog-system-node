import { describe, expect, it } from 'vitest';
import { Email } from '../../../src/member/domain/Email.js';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';

describe('Email', () => {
  it('유효한 이메일의 앞뒤 공백을 제거하고 소문자로 정규화한다', () => {
    const email = Email.create('  Blog.Member+1@Example.COM  ');

    expect(email.value).toBe('blog.member+1@example.com');
    expect(email.toString()).toBe('blog.member+1@example.com');
  });

  it.each(['member@sub.example.com', 'member@a.co'])(
    '서브도메인 또는 1글자 도메인 라벨을 포함한 유효한 이메일을 허용한다: %s',
    (raw) => {
      const email = Email.create(raw);

      expect(email.value).toBe(raw);
    },
  );

  it('정확히 254자 길이의 유효한 이메일을 허용한다', () => {
    const domain = '@example.com';
    const localPart = 'a'.repeat(Email.MAX_LENGTH - domain.length);
    const raw = `${localPart}${domain}`;

    const email = Email.create(raw);

    expect(email.value).toBe(raw);
    expect(email.value.length).toBe(254);
  });

  it('정규화된 값이 같으면 동등하고 다르면 동등하지 않다', () => {
    const first = Email.create('Member@Example.com');
    const second = Email.create('  member@example.com ');
    const third = Email.create('other@example.com');

    expect(first.equals(second)).toBe(true);
    expect(first.equals(third)).toBe(false);
  });

  it.each(['', '   ', '\t\n'])('빈 문자열 또는 공백만 있는 이메일을 거절한다: %j', (raw) => {
    let caught: unknown;
    try {
      Email.create(raw);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.name).toBe('MemberDomainException');
    expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_EMAIL);
    expect(domainError.message).toBe('이메일은 비어 있을 수 없습니다.');
  });

  it('254자를 초과하는 이메일을 거절한다', () => {
    const domain = '@example.com';
    const localPart = 'a'.repeat(Email.MAX_LENGTH - domain.length + 1);
    const raw = `${localPart}${domain}`;

    let caught: unknown;
    try {
      Email.create(raw);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_EMAIL);
    expect(domainError.message).toBe('이메일 길이는 254자를 초과할 수 없습니다.');
  });

  it.each([
    'plainaddress',
    '@example.com',
    'member@',
    'member@localhost',
    'member@example.c',
    '.member@example.com',
    'member.@example.com',
    'mem..ber@example.com',
    'member@-example.com',
    'member@example-.com',
    'mem ber@example.com',
    'member@example.com1',
    '한글@example.com',
  ])('유효하지 않은 이메일 형식을 거절한다: %s', (raw) => {
    let caught: unknown;
    try {
      Email.create(raw);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.errorCode).toBe(MemberErrorCode.INVALID_EMAIL);
    expect(domainError.message).toBe('이메일 형식이 올바르지 않습니다.');
  });
});
