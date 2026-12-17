import { createHash } from 'node:crypto';
import { AuthErrorCode } from '../domain/AuthErrorCode.js';
import { AuthException } from '../domain/AuthException.js';
import { RefreshTokenHash } from '../domain/RefreshTokenHash.js';
import { type RefreshTokenHasher } from '../domain/RefreshTokenHasher.js';

export class Sha256RefreshTokenHasher implements RefreshTokenHasher {
  public hash(rawRefreshToken: string): RefreshTokenHash {
    if (rawRefreshToken.trim().length === 0) {
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }
    const hex = createHash('sha256').update(rawRefreshToken, 'utf8').digest('hex');
    return RefreshTokenHash.create(hex);
  }
}
