import { BusinessException } from '../../common/exception/BusinessException.js';
import {
  COMMENT_ERROR_CATEGORIES,
  COMMENT_ERROR_DEFAULT_MESSAGES,
  type CommentErrorCode,
} from './CommentErrorCode.js';

export class CommentDomainException extends BusinessException {
  public readonly errorCode: CommentErrorCode;

  public constructor(errorCode: CommentErrorCode, message?: string) {
    super(
      errorCode,
      COMMENT_ERROR_CATEGORIES[errorCode],
      message ?? COMMENT_ERROR_DEFAULT_MESSAGES[errorCode],
    );
    this.name = 'CommentDomainException';
    this.errorCode = errorCode;
  }
}
