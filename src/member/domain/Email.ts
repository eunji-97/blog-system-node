import { MemberDomainException } from './MemberDomainException.js';
import { MemberErrorCode } from './MemberErrorCode.js';

const EMAIL_PATTERN =
  /^(?![.])(?!.*\.\.)[a-z0-9._%+-]+(?<![.])@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

export class Email {
  public static readonly MAX_LENGTH = 254;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): Email {
    const normalized = rawValue.trim().toLowerCase();
    if (normalized.length === 0) {
      throw new MemberDomainException(
        MemberErrorCode.INVALID_EMAIL,
        '이메일은 비어 있을 수 없습니다.',
      );
    }
    if (normalized.length > Email.MAX_LENGTH) {
      throw new MemberDomainException(
        MemberErrorCode.INVALID_EMAIL,
        '이메일 길이는 254자를 초과할 수 없습니다.',
      );
    }
    if (!EMAIL_PATTERN.test(normalized)) {
      throw new MemberDomainException(MemberErrorCode.INVALID_EMAIL);
    }
    return new Email(normalized);
  }

  public equals(other: Email): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }
}
