import { Email } from '../../member/domain/Email.js';
import { type MemberRepository } from '../../member/domain/MemberRepository.js';
import { AuthErrorCode } from '../domain/AuthErrorCode.js';
import { AuthException } from '../domain/AuthException.js';
import { type PasswordHasher } from '../domain/PasswordHasher.js';
import { RefreshToken } from '../domain/RefreshToken.js';
import { type RefreshTokenGenerator } from '../domain/RefreshTokenGenerator.js';
import { type RefreshTokenHasher } from '../domain/RefreshTokenHasher.js';
import { type RefreshTokenRepository } from '../domain/RefreshTokenRepository.js';
import { type TokenProvider } from '../domain/TokenProvider.js';
import { createBearerLoginResult, type LoginResult } from './LoginResult.js';

export type AuthClock = () => Date;

export interface AuthServiceDependencies {
  readonly memberRepository: MemberRepository;
  readonly passwordHasher: PasswordHasher;
  readonly tokenProvider: TokenProvider;
  readonly refreshTokenRepository: RefreshTokenRepository;
  readonly refreshTokenGenerator: RefreshTokenGenerator;
  readonly refreshTokenHasher: RefreshTokenHasher;
  readonly refreshTokenExpirationSeconds: number;
  readonly clock?: AuthClock;
}

function parseEmailOrReject(rawEmail: string): Email {
  try {
    return Email.create(rawEmail);
  } catch {
    throw new AuthException(AuthErrorCode.INVALID_CREDENTIALS);
  }
}

export class AuthService {
  private readonly memberRepository: MemberRepository;
  private readonly passwordHasher: PasswordHasher;
  private readonly tokenProvider: TokenProvider;
  private readonly refreshTokenRepository: RefreshTokenRepository;
  private readonly refreshTokenGenerator: RefreshTokenGenerator;
  private readonly refreshTokenHasher: RefreshTokenHasher;
  private readonly refreshTokenExpirationSeconds: number;
  private readonly clock: AuthClock;

  public constructor(dependencies: AuthServiceDependencies) {
    this.memberRepository = dependencies.memberRepository;
    this.passwordHasher = dependencies.passwordHasher;
    this.tokenProvider = dependencies.tokenProvider;
    this.refreshTokenRepository = dependencies.refreshTokenRepository;
    this.refreshTokenGenerator = dependencies.refreshTokenGenerator;
    this.refreshTokenHasher = dependencies.refreshTokenHasher;
    this.refreshTokenExpirationSeconds = dependencies.refreshTokenExpirationSeconds;
    this.clock = dependencies.clock ?? (() => new Date());
  }

  public async login(rawEmail: string, rawPassword: string): Promise<LoginResult> {
    if (rawPassword.trim().length === 0) {
      throw new AuthException(AuthErrorCode.INVALID_CREDENTIALS);
    }

    const email = parseEmailOrReject(rawEmail);
    const member = await this.memberRepository.findByEmail(email);
    if (member?.id === undefined || member.id === null) {
      throw new AuthException(AuthErrorCode.INVALID_CREDENTIALS);
    }

    const matched = await this.passwordHasher.matches(rawPassword, member.requirePasswordHash());
    if (!matched) {
      throw new AuthException(AuthErrorCode.INVALID_CREDENTIALS);
    }

    const now = this.clock();
    const rawRefreshToken = this.refreshTokenGenerator.generate();
    const refreshTokenHash = this.refreshTokenHasher.hash(rawRefreshToken);
    const expiresAt = new Date(now.getTime() + this.refreshTokenExpirationSeconds * 1000);
    await this.refreshTokenRepository.save(
      RefreshToken.issue(member.id, refreshTokenHash, now, expiresAt),
    );

    const accessToken = this.tokenProvider.createAccessToken(member.id);
    return createBearerLoginResult(
      accessToken,
      this.tokenProvider.accessTokenExpirationSeconds,
      rawRefreshToken,
      this.refreshTokenExpirationSeconds,
    );
  }

  public async refresh(rawRefreshToken: string): Promise<LoginResult> {
    const tokenHash = this.refreshTokenHasher.hash(rawRefreshToken);
    const existing = await this.refreshTokenRepository.findByTokenHash(tokenHash);
    if (existing === null) {
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }

    if (existing.revoked) {
      await this.refreshTokenRepository.revokeAllByTokenFamily(existing.tokenFamily);
      throw new AuthException(AuthErrorCode.REUSED_REFRESH_TOKEN);
    }

    const now = this.clock();
    if (existing.isExpired(now)) {
      throw new AuthException(AuthErrorCode.EXPIRED_REFRESH_TOKEN);
    }

    const member = await this.memberRepository.findActiveById(existing.memberId);
    if (member === null) {
      await this.refreshTokenRepository.revokeAllByTokenFamily(existing.tokenFamily);
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }

    const newRawRefreshToken = this.refreshTokenGenerator.generate();
    const newTokenHash = this.refreshTokenHasher.hash(newRawRefreshToken);
    const newExpiresAt = new Date(now.getTime() + this.refreshTokenExpirationSeconds * 1000);
    const rotated = existing.rotate(newTokenHash, now, newExpiresAt);
    await this.refreshTokenRepository.rotate(existing, rotated);

    const accessToken = this.tokenProvider.createAccessToken(existing.memberId);
    return createBearerLoginResult(
      accessToken,
      this.tokenProvider.accessTokenExpirationSeconds,
      newRawRefreshToken,
      this.refreshTokenExpirationSeconds,
    );
  }

  public async logout(rawRefreshToken: string): Promise<void> {
    const tokenHash = this.refreshTokenHasher.hash(rawRefreshToken);
    const existing = await this.refreshTokenRepository.findByTokenHash(tokenHash);
    if (existing === null) {
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }
    await this.refreshTokenRepository.revokeAllByTokenFamily(existing.tokenFamily);
  }
}
