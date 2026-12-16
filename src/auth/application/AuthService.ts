import { Email } from '../../member/domain/Email.js';
import { type MemberRepository } from '../../member/domain/MemberRepository.js';
import { AuthErrorCode } from '../domain/AuthErrorCode.js';
import { AuthException } from '../domain/AuthException.js';
import { type PasswordHasher } from '../domain/PasswordHasher.js';
import { type TokenProvider } from '../domain/TokenProvider.js';
import { createBearerLoginResult, type LoginResult } from './LoginResult.js';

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

  public constructor(
    memberRepository: MemberRepository,
    passwordHasher: PasswordHasher,
    tokenProvider: TokenProvider,
  ) {
    this.memberRepository = memberRepository;
    this.passwordHasher = passwordHasher;
    this.tokenProvider = tokenProvider;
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

    const matched = await this.passwordHasher.matches(rawPassword, member.passwordHash);
    if (!matched) {
      throw new AuthException(AuthErrorCode.INVALID_CREDENTIALS);
    }

    const accessToken = this.tokenProvider.createAccessToken(member.id);
    return createBearerLoginResult(accessToken, this.tokenProvider.accessTokenExpirationSeconds);
  }
}
