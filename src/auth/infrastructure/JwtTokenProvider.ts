import jwt from 'jsonwebtoken';
import { AuthErrorCode } from '../domain/AuthErrorCode.js';
import { AuthException } from '../domain/AuthException.js';
import { type TokenProvider } from '../domain/TokenProvider.js';
import { type JwtConfig } from './JwtConfig.js';

const POSITIVE_INTEGER_PATTERN = /^[1-9][0-9]*$/;

export type Clock = () => Date;

function parseSubjectMemberId(payload: string | jwt.JwtPayload): number {
  if (typeof payload === 'string' || typeof payload.sub !== 'string') {
    throw new AuthException(AuthErrorCode.INVALID_TOKEN);
  }
  if (!POSITIVE_INTEGER_PATTERN.test(payload.sub)) {
    throw new AuthException(AuthErrorCode.INVALID_TOKEN);
  }
  const memberId = Number(payload.sub);
  if (!Number.isSafeInteger(memberId)) {
    throw new AuthException(AuthErrorCode.INVALID_TOKEN);
  }
  return memberId;
}

export class JwtTokenProvider implements TokenProvider {
  public readonly accessTokenExpirationSeconds: number;
  private readonly secret: string;
  private readonly clock: Clock;

  public constructor(config: JwtConfig, clock: Clock = () => new Date()) {
    this.secret = config.secret;
    this.accessTokenExpirationSeconds = config.accessTokenExpirationSeconds;
    this.clock = clock;
  }

  public createAccessToken(memberId: number): string {
    if (!Number.isSafeInteger(memberId) || memberId <= 0) {
      throw new Error('회원 식별자는 1 이상의 안전한 정수이어야 합니다.');
    }
    const issuedAtSeconds = Math.floor(this.clock().getTime() / 1000);
    const expiresAtSeconds = issuedAtSeconds + this.accessTokenExpirationSeconds;

    return jwt.sign(
      {
        sub: String(memberId),
        iat: issuedAtSeconds,
        exp: expiresAtSeconds,
      },
      this.secret,
      {
        algorithm: 'HS256',
      },
    );
  }

  public extractMemberId(accessToken: string): number {
    if (accessToken.trim().length === 0) {
      throw new AuthException(AuthErrorCode.INVALID_TOKEN);
    }

    const nowSeconds = Math.floor(this.clock().getTime() / 1000);
    try {
      const payload = jwt.verify(accessToken, this.secret, {
        algorithms: ['HS256'],
        clockTimestamp: nowSeconds,
      });
      return parseSubjectMemberId(payload);
    } catch (error) {
      if (error instanceof AuthException) {
        throw error;
      }
      if (error instanceof jwt.TokenExpiredError) {
        throw new AuthException(AuthErrorCode.EXPIRED_TOKEN);
      }
      throw new AuthException(AuthErrorCode.INVALID_TOKEN);
    }
  }
}
