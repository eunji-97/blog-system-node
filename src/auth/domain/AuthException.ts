import { BusinessException } from '../../common/exception/BusinessException.js';
import {
  AUTH_ERROR_CATEGORIES,
  AUTH_ERROR_DEFAULT_MESSAGES,
  type AuthErrorCode,
} from './AuthErrorCode.js';

export class AuthException extends BusinessException {
  public readonly errorCode: AuthErrorCode;

  public constructor(errorCode: AuthErrorCode) {
    super(errorCode, AUTH_ERROR_CATEGORIES[errorCode], AUTH_ERROR_DEFAULT_MESSAGES[errorCode]);
    this.name = 'AuthException';
    this.errorCode = errorCode;
  }
}
