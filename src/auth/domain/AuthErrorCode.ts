import { ErrorCategory } from '../../common/exception/ErrorCategory.js';

export const AuthErrorCode = {
  AUTHENTICATION_REQUIRED: 'AUTHENTICATION_REQUIRED',
  INVALID_CREDENTIALS: 'INVALID_CREDENTIALS',
  INVALID_TOKEN: 'INVALID_TOKEN',
  EXPIRED_TOKEN: 'EXPIRED_TOKEN',
  INVALID_REFRESH_TOKEN: 'INVALID_REFRESH_TOKEN',
  EXPIRED_REFRESH_TOKEN: 'EXPIRED_REFRESH_TOKEN',
  REUSED_REFRESH_TOKEN: 'REUSED_REFRESH_TOKEN',
} as const;

export type AuthErrorCode = (typeof AuthErrorCode)[keyof typeof AuthErrorCode];

export const AUTH_ERROR_CATEGORIES: Readonly<Record<AuthErrorCode, ErrorCategory>> = {
  [AuthErrorCode.AUTHENTICATION_REQUIRED]: ErrorCategory.UNAUTHORIZED,
  [AuthErrorCode.INVALID_CREDENTIALS]: ErrorCategory.UNAUTHORIZED,
  [AuthErrorCode.INVALID_TOKEN]: ErrorCategory.UNAUTHORIZED,
  [AuthErrorCode.EXPIRED_TOKEN]: ErrorCategory.UNAUTHORIZED,
  [AuthErrorCode.INVALID_REFRESH_TOKEN]: ErrorCategory.UNAUTHORIZED,
  [AuthErrorCode.EXPIRED_REFRESH_TOKEN]: ErrorCategory.UNAUTHORIZED,
  [AuthErrorCode.REUSED_REFRESH_TOKEN]: ErrorCategory.UNAUTHORIZED,
};

export const AUTH_ERROR_DEFAULT_MESSAGES: Readonly<Record<AuthErrorCode, string>> = {
  [AuthErrorCode.AUTHENTICATION_REQUIRED]: '인증이 필요합니다.',
  [AuthErrorCode.INVALID_CREDENTIALS]: '이메일 또는 비밀번호가 일치하지 않습니다.',
  [AuthErrorCode.INVALID_TOKEN]: '유효하지 않은 액세스 토큰입니다.',
  [AuthErrorCode.EXPIRED_TOKEN]: '만료된 액세스 토큰입니다.',
  [AuthErrorCode.INVALID_REFRESH_TOKEN]: '유효하지 않은 리프레시 토큰입니다.',
  [AuthErrorCode.EXPIRED_REFRESH_TOKEN]: '만료된 리프레시 토큰입니다.',
  [AuthErrorCode.REUSED_REFRESH_TOKEN]: '이미 사용된 리프레시 토큰이 재사용되었습니다.',
};
