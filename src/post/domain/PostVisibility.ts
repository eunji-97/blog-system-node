import { PostDomainException } from './PostDomainException.js';
import { PostErrorCode } from './PostErrorCode.js';

export const PostVisibility = {
  PUBLIC: 'PUBLIC',
  PRIVATE: 'PRIVATE',
} as const;

export type PostVisibility = (typeof PostVisibility)[keyof typeof PostVisibility];

export const DEFAULT_POST_VISIBILITY: PostVisibility = PostVisibility.PUBLIC;

export function isPostVisibility(value: unknown): value is PostVisibility {
  return value === PostVisibility.PUBLIC || value === PostVisibility.PRIVATE;
}

export function parsePostVisibility(value: unknown): PostVisibility {
  if (!isPostVisibility(value)) {
    throw new PostDomainException(PostErrorCode.INVALID_POST_VISIBILITY);
  }
  return value;
}
