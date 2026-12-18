import 'dotenv/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { RefreshTokenRevocationEventListener } from '../../../src/auth/application/RefreshTokenRevocationEventListener.js';
import { RefreshToken } from '../../../src/auth/domain/RefreshToken.js';
import { RefreshTokenHash } from '../../../src/auth/domain/RefreshTokenHash.js';
import { PrismaRefreshTokenRepository } from '../../../src/auth/infrastructure/PrismaRefreshTokenRepository.js';
import { createPrismaClient } from '../../../src/common/infrastructure/prisma.js';
import { PrismaTransactionManager } from '../../../src/common/infrastructure/PrismaTransactionManager.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { PrismaMemberRepository } from '../../../src/member/infrastructure/PrismaMemberRepository.js';

const testDatabaseUrl = process.env['TEST_DATABASE_URL'] ?? process.env['DATABASE_URL'];
const prisma = createPrismaClient(testDatabaseUrl);
const transactionManager = new PrismaTransactionManager(prisma);
const memberRepository = new PrismaMemberRepository(prisma);
const refreshTokenRepository = new PrismaRefreshTokenRepository(prisma);
const revocationListener = new RefreshTokenRevocationEventListener(refreshTokenRepository);

describe('PrismaTransactionManager (MySQL atomic transaction integration)', () => {
  const issuedAt = new Date('2026-12-17T00:00:00.000Z');
  const expiresAt = new Date('2026-12-31T00:00:00.000Z');

  beforeEach(async () => {
    await prisma.refreshTokenRecord.deleteMany();
    await prisma.memberRecord.deleteMany();
  });

  afterAll(async () => {
    await prisma.refreshTokenRecord.deleteMany();
    await prisma.memberRecord.deleteMany();
    await prisma.$disconnect();
  });

  it('단일 트랜잭션 내에서 비밀번호 해시 갱신과 전 기기 리프레시 토큰 폐기를 원자적으로 커밋한다', async () => {
    const savedMember = await memberRepository.save(
      Member.register(
        Email.create('tx-commit@example.com'),
        PasswordHash.create('$2b$10$oldhash'),
        Nickname.create('트랜잭션1'),
      ),
    );
    if (savedMember.id === null) {
      throw new Error('savedMember.id must not be null');
    }
    const memberId = savedMember.id;
    const hashA = RefreshTokenHash.create('a'.repeat(64));
    const hashB = RefreshTokenHash.create('b'.repeat(64));
    await refreshTokenRepository.save(RefreshToken.issue(memberId, hashA, issuedAt, expiresAt));
    await refreshTokenRepository.save(RefreshToken.issue(memberId, hashB, issuedAt, expiresAt));

    await transactionManager.runInTransaction(async () => {
      savedMember.changePassword(PasswordHash.create('$2b$10$newhash'));
      await memberRepository.save(savedMember);
      await revocationListener.publish({ memberId });
    });

    const reloadedMember = await memberRepository.findById(memberId);
    expect(reloadedMember?.passwordHash?.value).toBe('$2b$10$newhash');
    expect((await refreshTokenRepository.findByTokenHash(hashA))?.revoked).toBe(true);
    expect((await refreshTokenRepository.findByTokenHash(hashB))?.revoked).toBe(true);
  });

  it('트랜잭션 내 후속 단계가 실패하면 선행 비밀번호 갱신과 토큰 폐기를 모두 롤백한다', async () => {
    const savedMember = await memberRepository.save(
      Member.register(
        Email.create('tx-rollback@example.com'),
        PasswordHash.create('$2b$10$originalhash'),
        Nickname.create('롤백회원1'),
      ),
    );
    if (savedMember.id === null) {
      throw new Error('savedMember.id must not be null');
    }
    const memberId = savedMember.id;
    const hashA = RefreshTokenHash.create('c'.repeat(64));
    await refreshTokenRepository.save(RefreshToken.issue(memberId, hashA, issuedAt, expiresAt));

    await expect(
      transactionManager.runInTransaction(async () => {
        savedMember.changePassword(PasswordHash.create('$2b$10$shouldrollback'));
        await memberRepository.save(savedMember);
        await revocationListener.publish({ memberId });
        throw new Error('simulated failure after revocation');
      }),
    ).rejects.toThrow('simulated failure after revocation');

    const reloadedMember = await memberRepository.findById(memberId);
    expect(reloadedMember?.passwordHash?.value).toBe('$2b$10$originalhash');
    expect((await refreshTokenRepository.findByTokenHash(hashA))?.revoked).toBe(false);
  });

  it('단일 트랜잭션 내에서 회원 탈퇴(NULL 비식별화)와 전 기기 리프레시 토큰 폐기를 원자적으로 커밋한다 (R44)', async () => {
    const savedMember = await memberRepository.save(
      Member.register(
        Email.create('tx-withdraw@example.com'),
        PasswordHash.create('$2b$10$withdrawhash'),
        Nickname.create('탈퇴트랜잭션1'),
      ),
    );
    if (savedMember.id === null) {
      throw new Error('savedMember.id must not be null');
    }
    const memberId = savedMember.id;
    const hashA = RefreshTokenHash.create('d'.repeat(64));
    const hashB = RefreshTokenHash.create('e'.repeat(64));
    await refreshTokenRepository.save(RefreshToken.issue(memberId, hashA, issuedAt, expiresAt));
    await refreshTokenRepository.save(RefreshToken.issue(memberId, hashB, issuedAt, expiresAt));

    const withdrawnAt = new Date('2026-12-18T06:00:00.000Z');
    await transactionManager.runInTransaction(async () => {
      savedMember.withdraw(withdrawnAt);
      await memberRepository.save(savedMember);
      await revocationListener.publish({ memberId });
    });

    const reloadedMember = await memberRepository.findById(memberId);
    expect(reloadedMember?.isWithdrawn()).toBe(true);
    expect(reloadedMember?.email).toBeNull();
    expect(reloadedMember?.nickname).toBeNull();
    expect(reloadedMember?.passwordHash).toBeNull();
    expect(reloadedMember?.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');
    expect((await refreshTokenRepository.findByTokenHash(hashA))?.revoked).toBe(true);
    expect((await refreshTokenRepository.findByTokenHash(hashB))?.revoked).toBe(true);
  });
});
