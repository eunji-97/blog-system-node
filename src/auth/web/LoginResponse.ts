import { type LoginResult } from '../application/LoginResult.js';

export interface LoginResponse {
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresInSeconds: number;
  readonly refreshToken: string;
  readonly refreshTokenExpiresInSeconds: number;
}

export function toLoginResponse(result: LoginResult): LoginResponse {
  return {
    accessToken: result.accessToken,
    tokenType: result.tokenType,
    expiresInSeconds: result.expiresInSeconds,
    refreshToken: result.refreshToken,
    refreshTokenExpiresInSeconds: result.refreshTokenExpiresInSeconds,
  };
}
