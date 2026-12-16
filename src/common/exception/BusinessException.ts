import { type ErrorCategory } from './ErrorCategory.js';

export class BusinessException extends Error {
  public readonly code: string;
  public readonly category: ErrorCategory;

  public constructor(code: string, category: ErrorCategory, message: string) {
    super(message);
    this.name = 'BusinessException';
    this.code = code;
    this.category = category;
  }
}
