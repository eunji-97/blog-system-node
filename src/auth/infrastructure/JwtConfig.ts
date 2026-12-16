export class JwtConfig {
  public static readonly MIN_SECRET_BYTES = 32;
  public static readonly DEFAULT_ACCESS_TOKEN_EXPIRATION_SECONDS = 1800;

  public readonly secret: string;
  public readonly accessTokenExpirationSeconds: number;

  private constructor(secret: string, accessTokenExpirationSeconds: number) {
    this.secret = secret;
    this.accessTokenExpirationSeconds = accessTokenExpirationSeconds;
  }

  public static create(
    secret: string,
    accessTokenExpirationSeconds: number = JwtConfig.DEFAULT_ACCESS_TOKEN_EXPIRATION_SECONDS,
  ): JwtConfig {
    if (Buffer.byteLength(secret, 'utf8') < JwtConfig.MIN_SECRET_BYTES) {
      throw new Error('JWT 서명 키는 UTF-8 기준 32바이트 이상이어야 합니다.');
    }
    if (!Number.isInteger(accessTokenExpirationSeconds) || accessTokenExpirationSeconds <= 0) {
      throw new Error('액세스 토큰 만료 시간은 1초 이상의 정수이어야 합니다.');
    }
    return new JwtConfig(secret, accessTokenExpirationSeconds);
  }

  public static fromEnv(
    env: Readonly<Record<string, string | undefined>> = process.env,
  ): JwtConfig {
    const secret = env['JWT_SECRET'];
    if (secret === undefined || secret.length === 0) {
      throw new Error('JWT_SECRET 환경 변수가 설정되어 있지 않습니다.');
    }

    const rawExpiration = env['JWT_ACCESS_TOKEN_EXPIRATION_SECONDS'];
    if (rawExpiration === undefined || rawExpiration.trim().length === 0) {
      return JwtConfig.create(secret, JwtConfig.DEFAULT_ACCESS_TOKEN_EXPIRATION_SECONDS);
    }

    const parsedExpiration = Number(rawExpiration);
    return JwtConfig.create(secret, parsedExpiration);
  }

  public toString(): string {
    return `JwtConfig[secret=****, accessTokenExpirationSeconds=${String(this.accessTokenExpirationSeconds)}]`;
  }

  public toJSON(): { readonly secret: string; readonly accessTokenExpirationSeconds: number } {
    return {
      secret: '****',
      accessTokenExpirationSeconds: this.accessTokenExpirationSeconds,
    };
  }
}
