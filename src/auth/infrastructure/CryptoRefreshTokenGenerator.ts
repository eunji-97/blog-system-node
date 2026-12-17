import { randomBytes } from 'node:crypto';
import { type RefreshTokenGenerator } from '../domain/RefreshTokenGenerator.js';

export class CryptoRefreshTokenGenerator implements RefreshTokenGenerator {
  public static readonly TOKEN_BYTES = 32;

  public generate(): string {
    return randomBytes(CryptoRefreshTokenGenerator.TOKEN_BYTES).toString('base64url');
  }
}
