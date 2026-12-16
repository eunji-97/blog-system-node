import { BusinessException } from '../../common/exception/BusinessException.js';
import {
  MEMBER_ERROR_CATEGORIES,
  MEMBER_ERROR_DEFAULT_MESSAGES,
  type MemberErrorCode,
} from './MemberErrorCode.js';

export class MemberDomainException extends BusinessException {
  public readonly errorCode: MemberErrorCode;

  public constructor(errorCode: MemberErrorCode, message?: string) {
    super(
      errorCode,
      MEMBER_ERROR_CATEGORIES[errorCode],
      message ?? MEMBER_ERROR_DEFAULT_MESSAGES[errorCode],
    );
    this.name = 'MemberDomainException';
    this.errorCode = errorCode;
  }
}
