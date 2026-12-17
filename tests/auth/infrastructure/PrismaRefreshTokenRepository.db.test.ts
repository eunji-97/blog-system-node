import 'dotenv/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { RefreshToken } from '../../../src/auth/domain/RefreshToken.js';
import { RefreshTokenHash } from '../../../src/auth/domain/RefreshTokenHash.js';
import { PrismaRefreshTokenRepository } from '../../../src/auth/infrastructure/PrismaRefreshTokenRepository.js';
import { createPrismaClient } from '../../../src/common/infrastructure/prisma.js';

const testDatabaseUrl = process.env['TEST_DATABASE_URL'] ?? process.env['DATABASE_URL'];
const prisma = createPrismaClient(testDatabaseUrl);
const repository = new PrismaRefreshTokenRepository(prisma);

describe('PrismaRefreshTokenRepository (MySQL integration)', () => {
  const issuedAt = new Date('2026-12-17T00:00:00.000Z');
  const expiresAt = new Date('2026-12-31T00:00:00.000Z');

  beforeEach(async () => {
    await prisma.refreshTokenRecord.deleteMany();
  });

  afterAll(async () => {
    await prisma.refreshTokenRecord.deleteMany();
    await prisma.$disconnect();
  });

  it('리프레시 토큰을 MySQL에 저장·회전하고 동일 패밀리만 일괄 폐기한다', async () => {
    const hashA1 = RefreshTokenHash.create('a'.repeat(64));
    const hashA2 = RefreshTokenHash.create('b'.repeat(64));
    const hashB1 = RefreshTokenHash.create('c'.repeat(64));

    const tokenA1 = await repository.save(RefreshToken.issue(1, hashA1, issuedAt, expiresAt));
    const tokenA2Draft = tokenA1.rotate(
      hashA2,
      new Date('2026-12-18T00:00:00.000Z'),
      new Date('2027-01-01T00:00:00.000Z'),
    );
    const tokenA2 = await repository.rotate(tokenA1, tokenA2Draft);
    const tokenB1 = await repository.save(RefreshToken.issue(1, hashB1, issuedAt, expiresAt));

    expect((await repository.findByTokenHash(hashA1))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(hashA2))?.revoked).toBe(false);
    expect(tokenA2.tokenFamily).toBe(tokenA1.tokenFamily);

    const revokedCount = await repository.revokeAllByTokenFamily(tokenA1.tokenFamily);
    expect(revokedCount).toBe(1);

    const familyA = await repository.findAllByTokenFamily(tokenA1.tokenFamily);
    expect(familyA).toHaveLength(2);
    expect(familyA.every((t) => t.revoked)).toBe(true);

    const familyB = await repository.findAllByTokenFamily(tokenB1.tokenFamily);
    expect(familyB).toHaveLength(1);
    expect(familyB[0]?.revoked).toBe(false);
  });

  it('동일한 token_hash 중복 저장 시 MySQL UNIQUE 제약조건을 INVALID_REFRESH_TOKEN으로 변환한다', async () => {
    const duplicateHash = RefreshTokenHash.create('d'.repeat(64));
    await repository.save(RefreshToken.issue(1, duplicateHash, issuedAt, expiresAt));

    await expect(
      repository.save(RefreshToken.issue(1, duplicateHash, issuedAt, expiresAt)),
    ).rejects.toMatchObject({
      errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
    });
  });

  it('revokeAllByMemberId는 MySQL에서 대상 회원의 다중 기기 패밀리만 모두 폐기하고 타 회원은 유지한다', async () => {
    const hashM1DeviceA = RefreshTokenHash.create('1'.repeat(64));
    const hashM1DeviceB = RefreshTokenHash.create('2'.repeat(64));
    const hashM2DeviceA = RefreshTokenHash.create('3'.repeat(64));

    await repository.save(RefreshToken.issue(10, hashM1DeviceA, issuedAt, expiresAt));
    await repository.save(RefreshToken.issue(10, hashM1DeviceB, issuedAt, expiresAt));
    await repository.save(RefreshToken.issue(20, hashM2DeviceA, issuedAt, expiresAt));

    const revokedCount = await repository.revokeAllByMemberId(10);
    expect(revokedCount).toBe(2);

    expect((await repository.findByTokenHash(hashM1DeviceA))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(hashM1DeviceB))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(hashM2DeviceA))?.revoked).toBe(false);
  });
});
