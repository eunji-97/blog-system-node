import { AuthErrorCode } from './AuthErrorCode.js';
import { AuthException } from './AuthException.js';

const SHA256_HEX_PATTERN = /^[0-9a-f]{64}$/;

export class RefreshTokenHash {
  public static readonly LENGTH = 64;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): RefreshTokenHash {
    if (!SHA256_HEX_PATTERN.test(rawValue)) {
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }
    return new RefreshTokenHash(rawValue);
  }

  public equals(other: RefreshTokenHash): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return 'RefreshTokenHash[****]';
  }

  public toJSON(): string {
    return 'RefreshTokenHash[****]';
  }
}
