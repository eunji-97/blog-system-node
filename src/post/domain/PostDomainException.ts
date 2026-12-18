import { BusinessException } from '../../common/exception/BusinessException.js';
import {
  POST_ERROR_CATEGORIES,
  POST_ERROR_DEFAULT_MESSAGES,
  type PostErrorCode,
} from './PostErrorCode.js';

export class PostDomainException extends BusinessException {
  public readonly errorCode: PostErrorCode;

  public constructor(errorCode: PostErrorCode, message?: string) {
    super(
      errorCode,
      POST_ERROR_CATEGORIES[errorCode],
      message ?? POST_ERROR_DEFAULT_MESSAGES[errorCode],
    );
    this.name = 'PostDomainException';
    this.errorCode = errorCode;
  }
}
