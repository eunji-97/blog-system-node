import { type Email } from './Email.js';
import { MemberDomainException } from './MemberDomainException.js';
import { MemberErrorCode } from './MemberErrorCode.js';
import { MemberStatus, WITHDRAWN_MEMBER_NICKNAME } from './MemberStatus.js';
import { type Nickname } from './Nickname.js';
import { type PasswordHash } from './PasswordHash.js';

export interface MemberSerializedView {
  readonly id: number | null;
  readonly status: MemberStatus;
  readonly email: string | null;
  readonly nickname: string | null;
  readonly withdrawnAt: string | null;
}

function isValidDate(value: Date): boolean {
  return !Number.isNaN(value.getTime());
}

function assertActiveFields(
  email: Email | null,
  passwordHash: PasswordHash | null,
  nickname: Nickname | null,
  withdrawnAt: Date | null,
): void {
  if (email === null || passwordHash === null || nickname === null || withdrawnAt !== null) {
    throw new MemberDomainException(MemberErrorCode.INVALID_MEMBER_STATE);
  }
}

function assertWithdrawnFields(
  email: Email | null,
  passwordHash: PasswordHash | null,
  nickname: Nickname | null,
  withdrawnAt: Date | null,
): void {
  if (
    email !== null ||
    passwordHash !== null ||
    nickname !== null ||
    withdrawnAt === null ||
    !isValidDate(withdrawnAt)
  ) {
    throw new MemberDomainException(MemberErrorCode.INVALID_MEMBER_STATE);
  }
}

export class Member {
  public readonly id: number | null;
  private _email: Email | null;
  private _passwordHash: PasswordHash | null;
  private _nickname: Nickname | null;
  private _status: MemberStatus;
  private _withdrawnAt: Date | null;

  private constructor(
    id: number | null,
    email: Email | null,
    passwordHash: PasswordHash | null,
    nickname: Nickname | null,
    status: MemberStatus,
    withdrawnAt: Date | null,
  ) {
    this.id = id;
    this._email = email;
    this._passwordHash = passwordHash;
    this._nickname = nickname;
    this._status = status;
    this._withdrawnAt = withdrawnAt === null ? null : new Date(withdrawnAt.getTime());
  }

  public get email(): Email | null {
    return this._email;
  }

  public get passwordHash(): PasswordHash | null {
    return this._passwordHash;
  }

  public get nickname(): Nickname | null {
    return this._nickname;
  }

  public get status(): MemberStatus {
    return this._status;
  }

  public get withdrawnAt(): Date | null {
    return this._withdrawnAt === null ? null : new Date(this._withdrawnAt.getTime());
  }

  public isActive(): boolean {
    return this._status === MemberStatus.ACTIVE;
  }

  public isWithdrawn(): boolean {
    return this._status === MemberStatus.WITHDRAWN;
  }

  public requireEmail(): Email {
    if (this._email === null) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    }
    return this._email;
  }

  public requirePasswordHash(): PasswordHash {
    if (this._passwordHash === null) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    }
    return this._passwordHash;
  }

  public requireNickname(): Nickname {
    if (this._nickname === null) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    }
    return this._nickname;
  }

  public displayNickname(): string {
    return this._nickname === null ? WITHDRAWN_MEMBER_NICKNAME : this._nickname.value;
  }

  public static register(email: Email, passwordHash: PasswordHash, nickname: Nickname): Member {
    return new Member(null, email, passwordHash, nickname, MemberStatus.ACTIVE, null);
  }

  public static reconstitute(
    id: number,
    email: Email | null,
    passwordHash: PasswordHash | null,
    nickname: Nickname | null,
    status: MemberStatus = MemberStatus.ACTIVE,
    withdrawnAt: Date | null = null,
  ): Member {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new MemberDomainException(MemberErrorCode.INVALID_MEMBER_ID);
    }

    if (status === MemberStatus.ACTIVE) {
      assertActiveFields(email, passwordHash, nickname, withdrawnAt);
      return new Member(id, email, passwordHash, nickname, status, null);
    }

    assertWithdrawnFields(email, passwordHash, nickname, withdrawnAt);
    return new Member(id, null, null, null, status, withdrawnAt);
  }

  public changeNickname(newNickname: Nickname): void {
    if (this.isWithdrawn()) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    }
    this._nickname = newNickname;
  }

  public changePassword(newPasswordHash: PasswordHash): void {
    if (this.isWithdrawn()) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    }
    this._passwordHash = newPasswordHash;
  }

  public withdraw(now: Date): void {
    if (this.isWithdrawn()) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_ALREADY_WITHDRAWN);
    }
    if (!isValidDate(now)) {
      throw new MemberDomainException(MemberErrorCode.INVALID_MEMBER_STATE);
    }
    this._email = null;
    this._passwordHash = null;
    this._nickname = null;
    this._status = MemberStatus.WITHDRAWN;
    this._withdrawnAt = new Date(now.getTime());
  }

  public toString(): string {
    return `Member(id=${String(this.id)}, status=${this._status}, email=${this._email?.value ?? 'null'}, nickname=${this._nickname?.value ?? 'null'})`;
  }

  public toJSON(): MemberSerializedView {
    return {
      id: this.id,
      status: this._status,
      email: this._email?.value ?? null,
      nickname: this._nickname?.value ?? null,
      withdrawnAt: this._withdrawnAt?.toISOString() ?? null,
    };
  }
}
