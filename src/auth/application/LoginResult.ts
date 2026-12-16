export interface LoginResult {
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresInSeconds: number;
}

export function createBearerLoginResult(
  accessToken: string,
  expiresInSeconds: number,
): LoginResult {
  return {
    accessToken,
    tokenType: 'Bearer',
    expiresInSeconds,
  };
}
