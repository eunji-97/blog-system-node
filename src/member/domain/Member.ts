import { type Email } from './Email.js';
import { MemberDomainException } from './MemberDomainException.js';
import { MemberErrorCode } from './MemberErrorCode.js';
import { type Nickname } from './Nickname.js';
import { type PasswordHash } from './PasswordHash.js';

export interface MemberSerializedView {
  readonly id: number | null;
  readonly email: string;
  readonly nickname: string;
}

export class Member {
  public readonly id: number | null;
  public readonly email: Email;
  private _passwordHash: PasswordHash;
  private _nickname: Nickname;

  private constructor(
    id: number | null,
    email: Email,
    passwordHash: PasswordHash,
    nickname: Nickname,
  ) {
    this.id = id;
    this.email = email;
    this._passwordHash = passwordHash;
    this._nickname = nickname;
  }

  public get passwordHash(): PasswordHash {
    return this._passwordHash;
  }

  public get nickname(): Nickname {
    return this._nickname;
  }

  public static register(email: Email, passwordHash: PasswordHash, nickname: Nickname): Member {
    return new Member(null, email, passwordHash, nickname);
  }

  public static reconstitute(
    id: number,
    email: Email,
    passwordHash: PasswordHash,
    nickname: Nickname,
  ): Member {
    if (!Number.isInteger(id) || id <= 0) {
      throw new MemberDomainException(MemberErrorCode.INVALID_MEMBER_ID);
    }
    return new Member(id, email, passwordHash, nickname);
  }

  public changeNickname(newNickname: Nickname): void {
    this._nickname = newNickname;
  }

  public changePassword(newPasswordHash: PasswordHash): void {
    this._passwordHash = newPasswordHash;
  }

  public toString(): string {
    return `Member(id=${String(this.id)}, email=${this.email.value}, nickname=${this._nickname.value})`;
  }

  public toJSON(): MemberSerializedView {
    return {
      id: this.id,
      email: this.email.value,
      nickname: this._nickname.value,
    };
  }
}
