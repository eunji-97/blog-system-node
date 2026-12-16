import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type PasswordHasher } from '../../../src/auth/domain/PasswordHasher.js';
import { toMemberResult } from '../../../src/member/application/MemberResult.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { type RawPassword } from '../../../src/member/domain/RawPassword.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

function createStubHasher() {
  const hashFn = vi.fn((raw: RawPassword) =>
    Promise.resolve(PasswordHash.create(`hashed:${raw.value}`)),
  );
  const matchesFn = vi.fn((raw: string, passwordHash: PasswordHash) =>
    Promise.resolve(passwordHash.value === `hashed:${raw}`),
  );
  const passwordHasher: PasswordHasher = {
    hash: hashFn,
    matches: matchesFn,
  };
  return { passwordHasher, hashFn, matchesFn };
}

describe('MemberService.register', () => {
  let memberRepository: InMemoryMemberRepository;

  beforeEach(() => {
    memberRepository = new InMemoryMemberRepository();
  });

  it('유효한 입력으로 회원을 가입시키고 정규화된 이메일과 비밀번호 해시를 저장한다', async () => {
    const { passwordHasher, hashFn } = createStubHasher();
    const service = new MemberService(memberRepository, passwordHasher);

    const result = await service.register('  NewMember@Example.COM ', 'Password1!', '신규회원1');

    expect(result).toEqual({
      id: 1,
      email: 'newmember@example.com',
      nickname: '신규회원1',
    });
    expect(hashFn).toHaveBeenCalledTimes(1);

    const stored = await memberRepository.findByEmail(Email.create('newmember@example.com'));
    expect(stored).not.toBeNull();
    expect(stored?.passwordHash.value).toBe('hashed:Password1!');
    expect(stored?.passwordHash.value).not.toBe('Password1!');
  });

  it('정규화 결과 이미 등록된 이메일이면 DUPLICATE_EMAIL을 던지고 해시를 생성하지 않는다', async () => {
    const { passwordHasher, hashFn } = createStubHasher();
    const service = new MemberService(memberRepository, passwordHasher);
    await service.register('dup@example.com', 'Password1!', '기존회원1');
    hashFn.mockClear();

    let caught: unknown;
    try {
      await service.register('  DUP@EXAMPLE.COM ', 'Password1!', '다른닉네임');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.DUPLICATE_EMAIL);
    expect(hashFn).not.toHaveBeenCalled();
  });

  it('이미 등록된 닉네임이면 DUPLICATE_NICKNAME을 던지고 해시를 생성하지 않는다', async () => {
    const { passwordHasher, hashFn } = createStubHasher();
    const service = new MemberService(memberRepository, passwordHasher);
    await service.register('first@example.com', 'Password1!', '중복닉네임');
    hashFn.mockClear();

    let caught: unknown;
    try {
      await service.register('second@example.com', 'Password1!', '중복닉네임');
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    expect((caught as MemberDomainException).errorCode).toBe(MemberErrorCode.DUPLICATE_NICKNAME);
    expect(hashFn).not.toHaveBeenCalled();
  });

  it('영속화되지 않은 Member를 toMemberResult로 변환하면 예외를 발생시킨다', () => {
    const unsaved = Member.register(
      Email.create('unsaved@example.com'),
      PasswordHash.create('$2b$10$hash'),
      Nickname.create('미저장회원'),
    );

    expect(() => toMemberResult(unsaved)).toThrow(
      '영속화되지 않은 회원은 결과로 변환할 수 없습니다.',
    );
  });

  it('식별자로 등록된 회원을 조회한다', async () => {
    const { passwordHasher } = createStubHasher();
    const service = new MemberService(memberRepository, passwordHasher);
    const created = await service.register('me@example.com', 'Password1!', '내정보회원1');

    const found = await service.findById(created.id);

    expect(found).toEqual({
      id: created.id,
      email: 'me@example.com',
      nickname: '내정보회원1',
    });
  });

  it('존재하지 않는 식별자로 조회하면 MEMBER_NOT_FOUND 예외를 던진다', async () => {
    const { passwordHasher } = createStubHasher();
    const service = new MemberService(memberRepository, passwordHasher);

    let caught: unknown;
    try {
      await service.findById(999);
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.errorCode).toBe(MemberErrorCode.MEMBER_NOT_FOUND);
    expect(domainError.message).toBe('회원을 찾을 수 없습니다.');
  });
});
