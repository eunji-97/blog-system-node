export interface LoginResult {
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresInSeconds: number;
  readonly refreshToken: string;
  readonly refreshTokenExpiresInSeconds: number;
}

export function createBearerLoginResult(
  accessToken: string,
  expiresInSeconds: number,
  refreshToken: string,
  refreshTokenExpiresInSeconds: number,
): LoginResult {
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresInSeconds,
    refreshToken,
    refreshTokenExpiresInSeconds,
  };
}
