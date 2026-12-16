import { MemberDomainException } from './MemberDomainException.js';
import { MemberErrorCode } from './MemberErrorCode.js';

const NICKNAME_PATTERN = /^[가-힣0-9]+$/;

export class Nickname {
  public static readonly MIN_LENGTH = 2;
  public static readonly MAX_LENGTH = 20;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): Nickname {
    const { length } = rawValue;
    if (length < Nickname.MIN_LENGTH || length > Nickname.MAX_LENGTH) {
      throw new MemberDomainException(
        MemberErrorCode.INVALID_NICKNAME,
        '닉네임 길이는 2자 이상 20자 이하이어야 합니다.',
      );
    }
    if (!NICKNAME_PATTERN.test(rawValue)) {
      throw new MemberDomainException(MemberErrorCode.INVALID_NICKNAME);
    }
    return new Nickname(rawValue);
  }

  public equals(other: Nickname): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }
}
