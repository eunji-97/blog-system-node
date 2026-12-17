import { AuthErrorCode } from './AuthErrorCode.js';
import { AuthException } from './AuthException.js';
import { type RefreshTokenHash } from './RefreshTokenHash.js';

export interface RefreshTokenSerializedView {
  readonly id: number | null;
  readonly memberId: number;
  readonly tokenFamily: string;
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly revoked: boolean;
}

function validateMemberId(memberId: number): void {
  if (!Number.isSafeInteger(memberId) || memberId <= 0) {
    throw new Error('회원 식별자는 1 이상의 안전한 정수이어야 합니다.');
  }
}

function validateTimestamps(issuedAt: Date, expiresAt: Date): void {
  const issuedMs = issuedAt.getTime();
  const expiresMs = expiresAt.getTime();
  if (Number.isNaN(issuedMs) || Number.isNaN(expiresMs) || expiresMs <= issuedMs) {
    throw new Error('만료 시각은 발급 시각 이후여야 합니다.');
  }
}

export class RefreshToken {
  public readonly id: number | null;
  public readonly memberId: number;
  public readonly tokenHash: RefreshTokenHash;
  public readonly tokenFamily: string;
  public readonly issuedAt: Date;
  public readonly expiresAt: Date;
  private _revoked: boolean;

  private constructor(
    id: number | null,
    memberId: number,
    tokenHash: RefreshTokenHash,
    tokenFamily: string,
    issuedAt: Date,
    expiresAt: Date,
    revoked: boolean,
  ) {
    this.id = id;
    this.memberId = memberId;
    this.tokenHash = tokenHash;
    this.tokenFamily = tokenFamily;
    this.issuedAt = new Date(issuedAt.getTime());
    this.expiresAt = new Date(expiresAt.getTime());
    this._revoked = revoked;
  }

  public get revoked(): boolean {
    return this._revoked;
  }

  public static issue(
    memberId: number,
    tokenHash: RefreshTokenHash,
    issuedAt: Date,
    expiresAt: Date,
  ): RefreshToken {
    validateMemberId(memberId);
    validateTimestamps(issuedAt, expiresAt);
    return new RefreshToken(
      null,
      memberId,
      tokenHash,
      crypto.randomUUID(),
      issuedAt,
      expiresAt,
      false,
    );
  }

  public static reconstitute(
    id: number,
    memberId: number,
    tokenHash: RefreshTokenHash,
    tokenFamily: string,
    issuedAt: Date,
    expiresAt: Date,
    revoked: boolean,
  ): RefreshToken {
    if (!Number.isSafeInteger(id) || id <= 0) {
      throw new Error('리프레시 토큰 식별자는 1 이상의 안전한 정수이어야 합니다.');
    }
    validateMemberId(memberId);
    if (tokenFamily.trim().length === 0) {
      throw new Error('토큰 패밀리는 비어 있을 수 없습니다.');
    }
    validateTimestamps(issuedAt, expiresAt);
    return new RefreshToken(id, memberId, tokenHash, tokenFamily, issuedAt, expiresAt, revoked);
  }

  public rotate(
    newTokenHash: RefreshTokenHash,
    newIssuedAt: Date,
    newExpiresAt: Date,
  ): RefreshToken {
    if (this._revoked) {
      throw new AuthException(AuthErrorCode.REUSED_REFRESH_TOKEN);
    }
    validateTimestamps(newIssuedAt, newExpiresAt);
    this._revoked = true;
    return new RefreshToken(
      null,
      this.memberId,
      newTokenHash,
      this.tokenFamily,
      newIssuedAt,
      newExpiresAt,
      false,
    );
  }

  public revoke(): void {
    this._revoked = true;
  }

  public isExpired(now: Date): boolean {
    return this.expiresAt.getTime() <= now.getTime();
  }

  public toString(): string {
    return `RefreshToken(id=${String(this.id)}, memberId=${String(this.memberId)}, tokenFamily=${this.tokenFamily}, issuedAt=${this.issuedAt.toISOString()}, expiresAt=${this.expiresAt.toISOString()}, revoked=${String(this._revoked)})`;
  }

  public toJSON(): RefreshTokenSerializedView {
    return {
      id: this.id,
      memberId: this.memberId,
      tokenFamily: this.tokenFamily,
      issuedAt: this.issuedAt.toISOString(),
      expiresAt: this.expiresAt.toISOString(),
      revoked: this._revoked,
    };
  }
}
