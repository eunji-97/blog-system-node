import { Prisma, type PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { RefreshToken } from '../../../src/auth/domain/RefreshToken.js';
import { RefreshTokenHash } from '../../../src/auth/domain/RefreshTokenHash.js';
import { PrismaRefreshTokenRepository } from '../../../src/auth/infrastructure/PrismaRefreshTokenRepository.js';

function createMockPrisma() {
  const refreshTokenRecord = {
    create: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  };
  const transaction = vi.fn();
  return {
    prisma: {
      refreshTokenRecord,
      $transaction: transaction,
    } as unknown as PrismaClient,
    refreshTokenRecord,
    transaction,
  };
}

describe('PrismaRefreshTokenRepository (unit)', () => {
  const issuedAt = new Date('2026-12-17T00:00:00.000Z');
  const expiresAt = new Date('2026-12-31T00:00:00.000Z');
  const hash1 = RefreshTokenHash.create('a'.repeat(64));
  const hash2 = RefreshTokenHash.create('b'.repeat(64));

  it('저장·조회·원자적 회전·패밀리 일괄 폐기를 도메인 모델로 매핑한다', async () => {
    const { prisma, refreshTokenRecord, transaction } = createMockPrisma();
    const record1 = {
      id: 1,
      memberId: 7,
      tokenHash: hash1.value,
      tokenFamily: '11111111-1111-4111-8111-111111111111',
      issuedAt,
      expiresAt,
      revoked: false,
    };
    const record2 = {
      ...record1,
      id: 2,
      tokenHash: hash2.value,
    };
    refreshTokenRecord.create.mockResolvedValue(record1);
    refreshTokenRecord.findUnique.mockResolvedValueOnce(record1).mockResolvedValueOnce(null);
    refreshTokenRecord.findMany.mockResolvedValue([record1, record2]);
    transaction.mockResolvedValue([{ ...record1, revoked: true }, record2]);
    refreshTokenRecord.updateMany.mockResolvedValue({ count: 2 });

    const repository = new PrismaRefreshTokenRepository(prisma);
    const saved = await repository.save(RefreshToken.issue(7, hash1, issuedAt, expiresAt));
    expect(saved.id).toBe(1);
    expect((await repository.findByTokenHash(hash1))?.id).toBe(1);
    expect(await repository.findByTokenHash(hash2)).toBeNull();
    expect(await repository.findAllByTokenFamily(record1.tokenFamily)).toHaveLength(2);

    const next = saved.rotate(hash2, issuedAt, expiresAt);
    const rotated = await repository.rotate(saved, next);
    expect(rotated.id).toBe(2);
    expect(transaction).toHaveBeenCalledTimes(1);

    expect(await repository.revokeAllByTokenFamily(record1.tokenFamily)).toBe(2);

    refreshTokenRecord.updateMany.mockResolvedValueOnce({ count: 3 });
    expect(await repository.revokeAllByMemberId(7)).toBe(3);
    expect(refreshTokenRecord.updateMany).toHaveBeenLastCalledWith({
      where: { memberId: 7, revoked: false },
      data: { revoked: true },
    });
  });

  it('Prisma P2002 중복 해시 오류를 INVALID_REFRESH_TOKEN으로 변환하고 기타 오류는 전파한다', async () => {
    const { prisma, refreshTokenRecord } = createMockPrisma();
    refreshTokenRecord.create
      .mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
          code: 'P2002',
          clientVersion: '6.19.3',
        }),
      )
      .mockRejectedValueOnce(new Error('db down'));

    const repository = new PrismaRefreshTokenRepository(prisma);
    await expect(
      repository.save(RefreshToken.issue(1, hash1, issuedAt, expiresAt)),
    ).rejects.toMatchObject({
      errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
    });
    await expect(
      repository.save(RefreshToken.issue(1, hash1, issuedAt, expiresAt)),
    ).rejects.toThrow('db down');
  });

  it('id가 없는 토큰으로 rotate 호출 시 INVALID_REFRESH_TOKEN을 던진다', async () => {
    const { prisma } = createMockPrisma();
    const repository = new PrismaRefreshTokenRepository(prisma);
    const unsaved = RefreshToken.issue(1, hash1, issuedAt, expiresAt);
    const next = unsaved.rotate(hash2, issuedAt, expiresAt);

    await expect(repository.rotate(unsaved, next)).rejects.toMatchObject({
      errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
    });
  });
});
