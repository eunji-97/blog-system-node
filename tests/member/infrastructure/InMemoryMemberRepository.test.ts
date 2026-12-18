import { beforeEach, describe, expect, it } from 'vitest';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberDomainException } from '../../../src/member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';

describe('InMemoryMemberRepository', () => {
  let repository: InMemoryMemberRepository;

  beforeEach(() => {
    repository = new InMemoryMemberRepository();
  });

  it('회원을 저장하고 자동 증가 id 및 정규화된 이메일·닉네임으로 조회한다', async () => {
    const member = Member.register(
      Email.create('  First@Example.COM '),
      PasswordHash.create('$2b$10$hashvalue1'),
      Nickname.create('첫회원1'),
    );

    const saved = await repository.save(member);

    expect(saved.id).toBe(1);
    expect(await repository.existsByEmail(Email.create('first@example.com'))).toBe(true);
    expect(await repository.existsByNickname(Nickname.create('첫회원1'))).toBe(true);
    expect(await repository.existsByEmail(Email.create('absent@example.com'))).toBe(false);
    expect(await repository.existsByNickname(Nickname.create('없는닉네임'))).toBe(false);

    const foundByEmail = await repository.findByEmail(Email.create('FIRST@EXAMPLE.COM'));
    expect(foundByEmail?.id).toBe(1);
    expect(foundByEmail?.nickname?.value).toBe('첫회원1');

    const foundById = await repository.findById(1);
    expect(foundById?.email?.value).toBe('first@example.com');
    expect(await repository.findByEmail(Email.create('absent@example.com'))).toBeNull();
    expect(await repository.findById(999)).toBeNull();
  });

  it('동일한 이메일로 중복 저장 시 DUPLICATE_EMAIL 예외를 발생시킨다', async () => {
    await repository.save(
      Member.register(
        Email.create('dup@example.com'),
        PasswordHash.create('$2b$10$hashvalue1'),
        Nickname.create('회원하나'),
      ),
    );

    await expect(
      repository.save(
        Member.register(
          Email.create('  DUP@EXAMPLE.COM '),
          PasswordHash.create('$2b$10$hashvalue2'),
          Nickname.create('회원둘'),
        ),
      ),
    ).rejects.toMatchObject({
      name: 'MemberDomainException',
      errorCode: MemberErrorCode.DUPLICATE_EMAIL,
      message: '이미 등록된 이메일입니다.',
    });
  });

  it('동일한 닉네임으로 중복 저장 시 DUPLICATE_NICKNAME 예외를 발생시킨다', async () => {
    await repository.save(
      Member.register(
        Email.create('one@example.com'),
        PasswordHash.create('$2b$10$hashvalue1'),
        Nickname.create('중복닉네임'),
      ),
    );

    let caught: unknown;
    try {
      await repository.save(
        Member.register(
          Email.create('two@example.com'),
          PasswordHash.create('$2b$10$hashvalue2'),
          Nickname.create('중복닉네임'),
        ),
      );
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(MemberDomainException);
    const domainError = caught as MemberDomainException;
    expect(domainError.errorCode).toBe(MemberErrorCode.DUPLICATE_NICKNAME);
    expect(domainError.message).toBe('이미 등록된 닉네임입니다.');
  });

  it('clear 호출 시 저장소와 시퀀스를 초기화한다', async () => {
    await repository.save(
      Member.register(
        Email.create('clear@example.com'),
        PasswordHash.create('$2b$10$hashvalue1'),
        Nickname.create('초기화1'),
      ),
    );

    repository.clear();

    const saved = await repository.save(
      Member.register(
        Email.create('clear@example.com'),
        PasswordHash.create('$2b$10$hashvalue2'),
        Nickname.create('초기화1'),
      ),
    );
    expect(saved.id).toBe(1);
  });

  it('기존 회원의 닉네임을 갱신하고 타 회원 닉네임 충돌을 거절한다', async () => {
    const first = await repository.save(
      Member.register(
        Email.create('first@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('첫회원1'),
      ),
    );
    await repository.save(
      Member.register(
        Email.create('second@example.com'),
        PasswordHash.create('$2b$10$hash2'),
        Nickname.create('둘째회원2'),
      ),
    );

    first.changeNickname(Nickname.create('변경첫회원1'));
    const updated = await repository.save(first);
    expect(updated.id).toBe(first.id);
    expect(updated.nickname?.value).toBe('변경첫회원1');
    expect(await repository.existsByNickname(Nickname.create('첫회원1'))).toBe(false);
    expect(await repository.existsByNickname(Nickname.create('변경첫회원1'))).toBe(true);

    updated.changeNickname(Nickname.create('둘째회원2'));
    await expect(repository.save(updated)).rejects.toMatchObject({
      errorCode: MemberErrorCode.DUPLICATE_NICKNAME,
    });
  });

  it('findAllByIds로 중복 식별자를 제거해 존재하는 회원만 일괄 조회한다', async () => {
    const first = await repository.save(
      Member.register(
        Email.create('batch1@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('배치회원1'),
      ),
    );
    const second = await repository.save(
      Member.register(
        Email.create('batch2@example.com'),
        PasswordHash.create('$2b$10$hash2'),
        Nickname.create('배치회원2'),
      ),
    );

    const found = await repository.findAllByIds([
      first.id ?? 0,
      first.id ?? 0,
      second.id ?? 0,
      999,
    ]);
    expect(found.map((member) => member.id)).toEqual([first.id, second.id]);
    expect(await repository.findAllByIds([])).toEqual([]);
  });

  it('탈퇴 저장 시 NULL 비식별화를 반영하고 findActiveById 제외 및 동일 이메일·닉네임 재가입을 허용한다 (R40, R42)', async () => {
    const first = await repository.save(
      Member.register(
        Email.create('rejoin@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('재가입닉1'),
      ),
    );
    const second = await repository.save(
      Member.register(
        Email.create('other@example.com'),
        PasswordHash.create('$2b$10$hash2'),
        Nickname.create('다른회원2'),
      ),
    );
    const withdrawnAt = new Date('2026-12-18T06:00:00.000Z');

    first.withdraw(withdrawnAt);
    second.withdraw(withdrawnAt);
    await repository.save(first);
    await repository.save(second);

    expect(await repository.existsByEmail(Email.create('rejoin@example.com'))).toBe(false);
    expect(await repository.existsByNickname(Nickname.create('재가입닉1'))).toBe(false);
    expect(await repository.findByEmail(Email.create('rejoin@example.com'))).toBeNull();
    expect(await repository.findActiveById(first.id ?? 0)).toBeNull();

    const reloaded = await repository.findById(first.id ?? 0);
    expect(reloaded?.isWithdrawn()).toBe(true);
    expect(reloaded?.email).toBeNull();
    expect(reloaded?.nickname).toBeNull();
    expect(reloaded?.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');

    const rejoined = await repository.save(
      Member.register(
        Email.create('rejoin@example.com'),
        PasswordHash.create('$2b$10$newhash'),
        Nickname.create('재가입닉1'),
      ),
    );
    expect(rejoined.id).not.toBe(first.id);
    expect((await repository.findActiveById(rejoined.id ?? 0))?.id).toBe(rejoined.id);
  });
});
