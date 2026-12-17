import { beforeEach, describe, expect, it } from 'vitest';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { RefreshToken } from '../../../src/auth/domain/RefreshToken.js';
import { RefreshTokenHash } from '../../../src/auth/domain/RefreshTokenHash.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';

describe('InMemoryRefreshTokenRepository', () => {
  const issuedAt = new Date('2026-12-17T00:00:00.000Z');
  const expiresAt = new Date('2026-12-31T00:00:00.000Z');
  let repository: InMemoryRefreshTokenRepository;

  beforeEach(() => {
    repository = new InMemoryRefreshTokenRepository();
  });

  it('리프레시 토큰을 저장하고 해시·패밀리로 조회한다', async () => {
    const hash = RefreshTokenHash.create('a'.repeat(64));
    const saved = await repository.save(RefreshToken.issue(1, hash, issuedAt, expiresAt));

    expect(saved.id).toBe(1);
    const found = await repository.findByTokenHash(hash);
    expect(found?.id).toBe(1);
    expect(found?.tokenFamily).toBe(saved.tokenFamily);
    expect(await repository.findByTokenHash(RefreshTokenHash.create('f'.repeat(64)))).toBeNull();
  });

  it('동일한 해시로 중복 저장 시 INVALID_REFRESH_TOKEN을 던진다', async () => {
    const hash = RefreshTokenHash.create('a'.repeat(64));
    await repository.save(RefreshToken.issue(1, hash, issuedAt, expiresAt));

    await expect(
      repository.save(RefreshToken.issue(1, hash, issuedAt, expiresAt)),
    ).rejects.toMatchObject({
      errorCode: AuthErrorCode.INVALID_REFRESH_TOKEN,
    });
  });

  it('rotate 호출 시 기존 토큰을 폐기하고 동일 패밀리의 신규 토큰을 저장한다', async () => {
    const hash1 = RefreshTokenHash.create('a'.repeat(64));
    const hash2 = RefreshTokenHash.create('b'.repeat(64));
    const original = await repository.save(RefreshToken.issue(1, hash1, issuedAt, expiresAt));

    const next = original.rotate(
      hash2,
      new Date('2026-12-18T00:00:00.000Z'),
      new Date('2027-01-01T00:00:00.000Z'),
    );
    const savedNext = await repository.rotate(original, next);

    expect(savedNext.id).toBe(2);
    expect(savedNext.tokenFamily).toBe(original.tokenFamily);
    expect((await repository.findByTokenHash(hash1))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(hash2))?.revoked).toBe(false);
  });

  it('revokeAllByTokenFamily는 대상 패밀리의 미폐기 토큰만 폐기하고 다른 패밀리는 유지한다', async () => {
    const hashA1 = RefreshTokenHash.create('1'.repeat(64));
    const hashA2 = RefreshTokenHash.create('2'.repeat(64));
    const hashB1 = RefreshTokenHash.create('3'.repeat(64));

    const tokenA1 = await repository.save(RefreshToken.issue(1, hashA1, issuedAt, expiresAt));
    const tokenA2 = tokenA1.rotate(
      hashA2,
      new Date('2026-12-18T00:00:00.000Z'),
      new Date('2027-01-01T00:00:00.000Z'),
    );
    await repository.rotate(tokenA1, tokenA2);

    const tokenB1 = await repository.save(RefreshToken.issue(1, hashB1, issuedAt, expiresAt));

    const revokedCount = await repository.revokeAllByTokenFamily(tokenA1.tokenFamily);
    expect(revokedCount).toBe(1);

    const familyA = await repository.findAllByTokenFamily(tokenA1.tokenFamily);
    expect(familyA).toHaveLength(2);
    expect(familyA.every((t) => t.revoked)).toBe(true);

    const familyB = await repository.findAllByTokenFamily(tokenB1.tokenFamily);
    expect(familyB).toHaveLength(1);
    expect(familyB[0]?.revoked).toBe(false);

    repository.clear();
    expect(await repository.findAllByTokenFamily(tokenA1.tokenFamily)).toHaveLength(0);
  });

  it('revokeAllByMemberId는 대상 회원의 모든 토큰 패밀리만 폐기하고 타 회원 토큰은 유지한다', async () => {
    const hashMember1DeviceA = RefreshTokenHash.create('a'.repeat(64));
    const hashMember1DeviceB = RefreshTokenHash.create('b'.repeat(64));
    const hashMember2DeviceA = RefreshTokenHash.create('c'.repeat(64));

    const m1DeviceA = await repository.save(
      RefreshToken.issue(1, hashMember1DeviceA, issuedAt, expiresAt),
    );
    const m1DeviceB = await repository.save(
      RefreshToken.issue(1, hashMember1DeviceB, issuedAt, expiresAt),
    );
    const m2DeviceA = await repository.save(
      RefreshToken.issue(2, hashMember2DeviceA, issuedAt, expiresAt),
    );

    const revokedCount = await repository.revokeAllByMemberId(1);
    expect(revokedCount).toBe(2);
    expect(await repository.revokeAllByMemberId(1)).toBe(0);

    expect((await repository.findByTokenHash(m1DeviceA.tokenHash))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(m1DeviceB.tokenHash))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(m2DeviceA.tokenHash))?.revoked).toBe(false);
  });
});
