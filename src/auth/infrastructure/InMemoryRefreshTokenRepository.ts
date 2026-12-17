import { AuthErrorCode } from '../domain/AuthErrorCode.js';
import { AuthException } from '../domain/AuthException.js';
import { RefreshToken } from '../domain/RefreshToken.js';
import { type RefreshTokenHash } from '../domain/RefreshTokenHash.js';
import { type RefreshTokenRepository } from '../domain/RefreshTokenRepository.js';

function cloneToken(
  id: number,
  token: RefreshToken,
  revoked: boolean = token.revoked,
): RefreshToken {
  return RefreshToken.reconstitute(
    id,
    token.memberId,
    token.tokenHash,
    token.tokenFamily,
    token.issuedAt,
    token.expiresAt,
    revoked,
  );
}

export class InMemoryRefreshTokenRepository implements RefreshTokenRepository {
  private readonly store = new Map<number, RefreshToken>();
  private nextId = 1;

  public save(token: RefreshToken): Promise<RefreshToken> {
    for (const existing of this.store.values()) {
      if (existing.id === token.id) {
        continue;
      }
      if (existing.tokenHash.equals(token.tokenHash)) {
        return Promise.reject(new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN));
      }
    }

    const assignedId = token.id ?? this.nextId++;
    const saved = cloneToken(assignedId, token);
    this.store.set(assignedId, saved);
    return Promise.resolve(cloneToken(assignedId, saved));
  }

  public findByTokenHash(tokenHash: RefreshTokenHash): Promise<RefreshToken | null> {
    for (const existing of this.store.values()) {
      if (existing.tokenHash.equals(tokenHash) && existing.id !== null) {
        return Promise.resolve(cloneToken(existing.id, existing));
      }
    }
    return Promise.resolve(null);
  }

  public findAllByTokenFamily(tokenFamily: string): Promise<RefreshToken[]> {
    const result: RefreshToken[] = [];
    for (const existing of this.store.values()) {
      if (existing.tokenFamily === tokenFamily && existing.id !== null) {
        result.push(cloneToken(existing.id, existing));
      }
    }
    return Promise.resolve(result);
  }

  public async rotate(revokedToken: RefreshToken, newToken: RefreshToken): Promise<RefreshToken> {
    if (revokedToken.id === null || !this.store.has(revokedToken.id)) {
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }
    for (const existing of this.store.values()) {
      if (existing.tokenHash.equals(newToken.tokenHash)) {
        throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
      }
    }

    const existing = this.store.get(revokedToken.id);
    if (existing?.id === undefined || existing.id === null) {
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }
    this.store.set(existing.id, cloneToken(existing.id, existing, true));

    return this.save(newToken);
  }

  public revokeAllByTokenFamily(tokenFamily: string): Promise<number> {
    let revokedCount = 0;
    for (const [id, existing] of this.store.entries()) {
      if (existing.tokenFamily === tokenFamily && !existing.revoked) {
        this.store.set(id, cloneToken(id, existing, true));
        revokedCount += 1;
      }
    }
    return Promise.resolve(revokedCount);
  }

  public revokeAllByMemberId(memberId: number): Promise<number> {
    let revokedCount = 0;
    for (const [id, existing] of this.store.entries()) {
      if (existing.memberId === memberId && !existing.revoked) {
        this.store.set(id, cloneToken(id, existing, true));
        revokedCount += 1;
      }
    }
    return Promise.resolve(revokedCount);
  }

  public clear(): void {
    this.store.clear();
    this.nextId = 1;
  }
}
