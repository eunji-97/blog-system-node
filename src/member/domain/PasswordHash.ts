import { MemberDomainException } from './MemberDomainException.js';
import { MemberErrorCode } from './MemberErrorCode.js';

export class PasswordHash {
  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): PasswordHash {
    if (rawValue.trim().length === 0) {
      throw new MemberDomainException(MemberErrorCode.INVALID_PASSWORD_HASH);
    }
    return new PasswordHash(rawValue);
  }

  public equals(other: PasswordHash): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return 'PasswordHash[****]';
  }

  public toJSON(): string {
    return 'PasswordHash[****]';
  }
}
