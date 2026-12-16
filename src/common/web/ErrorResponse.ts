import {
  COMMON_ERROR_DEFAULT_MESSAGES,
  type CommonErrorCode,
} from '../exception/CommonErrorCode.js';

export interface ErrorResponse {
  readonly code: string;
  readonly message: string;
  readonly timestamp: string;
}

export function createErrorResponse(code: string, message: string): ErrorResponse {
  return {
    code,
    message,
    timestamp: new Date().toISOString(),
  };
}

export function createCommonErrorResponse(errorCode: CommonErrorCode): ErrorResponse {
  return createErrorResponse(errorCode, COMMON_ERROR_DEFAULT_MESSAGES[errorCode]);
}
