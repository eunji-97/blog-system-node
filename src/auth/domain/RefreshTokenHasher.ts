import { type RefreshTokenHash } from './RefreshTokenHash.js';

export interface RefreshTokenHasher {
  hash(rawRefreshToken: string): RefreshTokenHash;
}
