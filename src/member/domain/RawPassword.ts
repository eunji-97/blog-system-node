import { MemberDomainException } from './MemberDomainException.js';
import { MemberErrorCode } from './MemberErrorCode.js';

const UPPERCASE_PATTERN = /[A-Z]/;
const LOWERCASE_PATTERN = /[a-z]/;
const DIGIT_PATTERN = /[0-9]/;
const SPECIAL_CHAR_PATTERN = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;

function containsRequiredCharacterTypes(rawValue: string): boolean {
  return (
    UPPERCASE_PATTERN.test(rawValue) &&
    LOWERCASE_PATTERN.test(rawValue) &&
    DIGIT_PATTERN.test(rawValue) &&
    SPECIAL_CHAR_PATTERN.test(rawValue)
  );
}

export class RawPassword {
  public static readonly MIN_LENGTH = 8;
  public static readonly MAX_LENGTH = 72;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): RawPassword {
    const { length } = rawValue;
    if (length < RawPassword.MIN_LENGTH || length > RawPassword.MAX_LENGTH) {
      throw new MemberDomainException(
        MemberErrorCode.INVALID_RAW_PASSWORD,
        '원문 비밀번호 길이는 8자 이상 72자 이하이어야 합니다.',
      );
    }
    if (!containsRequiredCharacterTypes(rawValue)) {
      throw new MemberDomainException(MemberErrorCode.INVALID_RAW_PASSWORD);
    }
    return new RawPassword(rawValue);
  }

  public toString(): string {
    return 'RawPassword[****]';
  }

  public toJSON(): string {
    return 'RawPassword[****]';
  }
}
