import { type Post } from '../domain/Post.js';

export interface PostDetailResult {
  readonly id: number;
  readonly authorId: number;
  readonly authorNickname: string;
  readonly title: string;
  readonly content: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PostSummaryResult {
  readonly id: number;
  readonly authorId: number;
  readonly authorNickname: string;
  readonly title: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface PostPageResult {
  readonly items: readonly PostSummaryResult[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

function requirePersistedPostId(post: Post): number {
  if (post.id === null) {
    throw new Error('영속화되지 않은 게시글은 결과로 변환할 수 없습니다.');
  }
  return post.id;
}

export function toPostDetailResult(post: Post, authorNickname: string): PostDetailResult {
  return {
    id: requirePersistedPostId(post),
    authorId: post.authorId,
    authorNickname,
    title: post.title.value,
    content: post.content.value,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}

export function toPostSummaryResult(post: Post, authorNickname: string): PostSummaryResult {
  return {
    id: requirePersistedPostId(post),
    authorId: post.authorId,
    authorNickname,
    title: post.title.value,
    createdAt: post.createdAt,
    updatedAt: post.updatedAt,
  };
}
