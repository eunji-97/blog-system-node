import { CommentDomainException } from './CommentDomainException.js';
import { CommentErrorCode } from './CommentErrorCode.js';

export class CommentContent {
  public static readonly MIN_LENGTH = 1;
  public static readonly MAX_LENGTH = 1_000;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): CommentContent {
    if (
      rawValue.trim().length < CommentContent.MIN_LENGTH ||
      rawValue.length > CommentContent.MAX_LENGTH
    ) {
      throw new CommentDomainException(CommentErrorCode.INVALID_COMMENT_CONTENT);
    }
    return new CommentContent(rawValue);
  }

  public equals(other: CommentContent): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }
}
