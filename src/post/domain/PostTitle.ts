import { PostDomainException } from './PostDomainException.js';
import { PostErrorCode } from './PostErrorCode.js';

export class PostTitle {
  public static readonly MIN_LENGTH = 1;
  public static readonly MAX_LENGTH = 100;

  public readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  public static create(rawValue: string): PostTitle {
    const trimmed = rawValue.trim();
    if (trimmed.length < PostTitle.MIN_LENGTH || trimmed.length > PostTitle.MAX_LENGTH) {
      throw new PostDomainException(PostErrorCode.INVALID_POST_TITLE);
    }
    return new PostTitle(trimmed);
  }

  public equals(other: PostTitle): boolean {
    return this.value === other.value;
  }

  public toString(): string {
    return this.value;
  }
}
