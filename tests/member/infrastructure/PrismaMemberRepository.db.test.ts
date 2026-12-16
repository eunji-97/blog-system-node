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
    expect(foundByEmail?.passwordHash.value).toBe('$2b$10$mysqlhashvalue');

    expect(saved.id).not.toBeNull();
    if (saved.id === null) {
      throw new Error('saved.id must not be null');
    }
    const foundById = await repository.findById(saved.id);
    expect(foundById?.nickname.value).toBe('마이에스큐엘1');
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
});
