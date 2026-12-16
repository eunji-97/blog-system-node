import { type LoginResult } from '../application/LoginResult.js';

export interface LoginResponse {
  readonly accessToken: string;
  readonly tokenType: 'Bearer';
  readonly expiresInSeconds: number;
}

export function toLoginResponse(result: LoginResult): LoginResponse {
  return {
    accessToken: result.accessToken,
    tokenType: result.tokenType,
    expiresInSeconds: result.expiresInSeconds,
  };
}
