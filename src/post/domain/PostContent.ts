import { PostDomainException } from './PostDomainException.js';
import { PostErrorCode } from './PostErrorCode.js';

export class PostContent {
  public static readonly MIN_LENGTH = 1;
  public static readonly MAX_LENGTH = 10_000;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): PostContent {
    if (
      rawValue.trim().length < PostContent.MIN_LENGTH ||
      rawValue.length > PostContent.MAX_LENGTH
    ) {
      throw new PostDomainException(PostErrorCode.INVALID_POST_CONTENT);
    }
    return new PostContent(rawValue);
  }

  public equals(other: PostContent): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }
}
