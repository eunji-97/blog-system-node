import { describe, expect, it } from 'vitest';
import { RefreshTokenRevocationEventListener } from '../../../src/auth/application/RefreshTokenRevocationEventListener.js';
import { RefreshToken } from '../../../src/auth/domain/RefreshToken.js';
import { RefreshTokenHash } from '../../../src/auth/domain/RefreshTokenHash.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';

describe('RefreshTokenRevocationEventListener', () => {
  const issuedAt = new Date('2026-12-17T00:00:00.000Z');
  const expiresAt = new Date('2026-12-31T00:00:00.000Z');

  it('MemberPasswordChangedEvent 수신 시 해당 회원의 모든 기기 리프레시 토큰만 일괄 폐기한다', async () => {
    const repository = new InMemoryRefreshTokenRepository();
    const listener = new RefreshTokenRevocationEventListener(repository);

    const hashDeviceA = RefreshTokenHash.create('a'.repeat(64));
    const hashDeviceB = RefreshTokenHash.create('b'.repeat(64));
    const hashOtherMember = RefreshTokenHash.create('c'.repeat(64));

    await repository.save(RefreshToken.issue(1, hashDeviceA, issuedAt, expiresAt));
    await repository.save(RefreshToken.issue(1, hashDeviceB, issuedAt, expiresAt));
    await repository.save(RefreshToken.issue(2, hashOtherMember, issuedAt, expiresAt));

    await listener.publish({ memberId: 1 });

    expect((await repository.findByTokenHash(hashDeviceA))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(hashDeviceB))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(hashOtherMember))?.revoked).toBe(false);
  });

  it('MemberWithdrawnEvent 수신 시 해당 회원의 모든 기기 리프레시 토큰만 일괄 폐기한다 (R44)', async () => {
    const repository = new InMemoryRefreshTokenRepository();
    const listener = new RefreshTokenRevocationEventListener(repository);

    const hashDeviceA = RefreshTokenHash.create('d'.repeat(64));
    const hashOtherMember = RefreshTokenHash.create('e'.repeat(64));

    await repository.save(RefreshToken.issue(10, hashDeviceA, issuedAt, expiresAt));
    await repository.save(RefreshToken.issue(20, hashOtherMember, issuedAt, expiresAt));

    await listener.publish({ memberId: 10 });

    expect((await repository.findByTokenHash(hashDeviceA))?.revoked).toBe(true);
    expect((await repository.findByTokenHash(hashOtherMember))?.revoked).toBe(false);
  });
});
