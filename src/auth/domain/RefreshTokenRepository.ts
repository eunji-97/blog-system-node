import { type RefreshToken } from './RefreshToken.js';
import { type RefreshTokenHash } from './RefreshTokenHash.js';

export interface RefreshTokenRepository {
  save(token: RefreshToken): Promise<RefreshToken>;
  findByTokenHash(tokenHash: RefreshTokenHash): Promise<RefreshToken | null>;
  findAllByTokenFamily(tokenFamily: string): Promise<RefreshToken[]>;
  rotate(revokedToken: RefreshToken, newToken: RefreshToken): Promise<RefreshToken>;
  revokeAllByTokenFamily(tokenFamily: string): Promise<number>;
  revokeAllByMemberId(memberId: number): Promise<number>;
}
