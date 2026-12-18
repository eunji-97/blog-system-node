import 'dotenv/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../../../src/common/infrastructure/prisma.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { PrismaMemberRepository } from '../../../src/member/infrastructure/PrismaMemberRepository.js';

const testDatabaseUrl = process.env['TEST_DATABASE_URL'] ?? process.env['DATABASE_URL'];
const prisma = createPrismaClient(testDatabaseUrl);
const repository = new PrismaMemberRepository(prisma);

function requireId(member: Member): number {
  if (member.id === null) {
    throw new Error('saved member id must not be null');
  }
  return member.id;
}

describe('PrismaMemberRepository (MySQL integration)', () => {
  beforeEach(async () => {
    await prisma.memberRecord.deleteMany();
  });

  afterAll(async () => {
    await prisma.memberRecord.deleteMany();
    await prisma.$disconnect();
  });

  it('회원을 MySQL에 영속화하고 이메일·식별자로 복원한다', async () => {
    const saved = await repository.save(
      Member.register(
        Email.create('  Mysql@Example.COM '),
        PasswordHash.create('$2b$10$mysqlhashvalue'),
        Nickname.create('마이에스큐엘1'),
      ),
    );

    expect(saved.id).not.toBeNull();
    expect(await repository.existsByEmail(Email.create('mysql@example.com'))).toBe(true);
    expect(await repository.existsByNickname(Nickname.create('마이에스큐엘1'))).toBe(true);

    const foundByEmail = await repository.findByEmail(Email.create('MYSQL@EXAMPLE.COM'));
    expect(foundByEmail?.id).toBe(saved.id);
    expect(foundByEmail?.passwordHash?.value).toBe('$2b$10$mysqlhashvalue');

    expect(saved.id).not.toBeNull();
    if (saved.id === null) {
      throw new Error('saved.id must not be null');
    }
    const foundById = await repository.findById(saved.id);
    expect(foundById?.nickname?.value).toBe('마이에스큐엘1');
  });

  it('동일 이메일 저장 시 MySQL UNIQUE 제약조건을 DUPLICATE_EMAIL로 변환한다', async () => {
    await repository.save(
      Member.register(
        Email.create('unique@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('유니크1'),
      ),
    );

    await expect(
      repository.save(
        Member.register(
          Email.create('unique@example.com'),
          PasswordHash.create('$2b$10$hash2'),
          Nickname.create('유니크2'),
        ),
      ),
    ).rejects.toMatchObject({
      errorCode: MemberErrorCode.DUPLICATE_EMAIL,
    });
  });

  it('동일 닉네임 저장 시 MySQL UNIQUE 제약조건을 DUPLICATE_NICKNAME으로 변환한다', async () => {
    await repository.save(
      Member.register(
        Email.create('nick1@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('중복닉'),
      ),
    );

    await expect(
      repository.save(
        Member.register(
          Email.create('nick2@example.com'),
          PasswordHash.create('$2b$10$hash2'),
          Nickname.create('중복닉'),
        ),
      ),
    ).rejects.toMatchObject({
      errorCode: MemberErrorCode.DUPLICATE_NICKNAME,
    });
  });

  it('기존 회원의 닉네임을 MySQL에 갱신하고 타 회원 닉네임 중복 갱신을 DUPLICATE_NICKNAME으로 변환한다', async () => {
    const first = await repository.save(
      Member.register(
        Email.create('update1@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('기존닉1'),
      ),
    );
    await repository.save(
      Member.register(
        Email.create('update2@example.com'),
        PasswordHash.create('$2b$10$hash2'),
        Nickname.create('타인닉2'),
      ),
    );

    first.changeNickname(Nickname.create('갱신닉1'));
    const updated = await repository.save(first);
    expect(updated.id).toBe(first.id);
    expect(updated.nickname?.value).toBe('갱신닉1');

    if (updated.id === null) {
      throw new Error('updated.id must not be null');
    }
    const reloaded = await repository.findById(updated.id);
    expect(reloaded?.nickname?.value).toBe('갱신닉1');

    updated.changeNickname(Nickname.create('타인닉2'));
    await expect(repository.save(updated)).rejects.toMatchObject({
      errorCode: MemberErrorCode.DUPLICATE_NICKNAME,
    });
  });

  it('findAllByIds로 MySQL에서 여러 회원을 한 번에 일괄 조회한다', async () => {
    const first = await repository.save(
      Member.register(
        Email.create('multi1@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('일괄회원1'),
      ),
    );
    const second = await repository.save(
      Member.register(
        Email.create('multi2@example.com'),
        PasswordHash.create('$2b$10$hash2'),
        Nickname.create('일괄회원2'),
      ),
    );
    if (first.id === null || second.id === null) {
      throw new Error('saved ids must not be null');
    }

    const found = await repository.findAllByIds([first.id, first.id, second.id, 999999]);
    expect(found.map((member) => member.id).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([
      first.id,
      second.id,
    ]);
    expect(await repository.findAllByIds([])).toEqual([]);
  });

  it('MySQL에서 회원 탈퇴 NULL 비식별화, 다중 NULL 공존, findActiveById 제외 및 동일 이메일·닉네임 재가입을 검증한다 (R40, R42)', async () => {
    const first = await repository.save(
      Member.register(
        Email.create('rejoin@example.com'),
        PasswordHash.create('$2b$10$hash1'),
        Nickname.create('재가입회원1'),
      ),
    );
    const second = await repository.save(
      Member.register(
        Email.create('second@example.com'),
        PasswordHash.create('$2b$10$hash2'),
        Nickname.create('둘째회원2'),
      ),
    );
    const firstId = requireId(first);
    requireId(second);

    const withdrawnAt = new Date('2026-12-18T06:00:00.000Z');
    first.withdraw(withdrawnAt);
    second.withdraw(withdrawnAt);
    await repository.save(first);
    await repository.save(second);

    const reloaded = await repository.findById(firstId);
    expect(reloaded?.isWithdrawn()).toBe(true);
    expect(reloaded?.email).toBeNull();
    expect(reloaded?.passwordHash).toBeNull();
    expect(reloaded?.nickname).toBeNull();
    expect(reloaded?.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');
    expect(await repository.findActiveById(firstId)).toBeNull();
    expect(await repository.existsByEmail(Email.create('rejoin@example.com'))).toBe(false);
    expect(await repository.existsByNickname(Nickname.create('재가입회원1'))).toBe(false);
    expect(await repository.findByEmail(Email.create('rejoin@example.com'))).toBeNull();

    const rejoined = await repository.save(
      Member.register(
        Email.create('rejoin@example.com'),
        PasswordHash.create('$2b$10$rejoinhash'),
        Nickname.create('재가입회원1'),
      ),
    );
    const rejoinedId = requireId(rejoined);
    expect(rejoinedId).not.toBe(firstId);
    expect((await repository.findActiveById(rejoinedId))?.nickname?.value).toBe('재가입회원1');
  });
});
