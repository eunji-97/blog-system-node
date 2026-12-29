import { type Comment } from '../domain/Comment.js';

export interface CommentItemResult {
  readonly id: number;
  readonly postId: number;
  readonly authorId: number;
  readonly authorNickname: string;
  readonly content: string;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export interface CommentPageResult {
  readonly items: readonly CommentItemResult[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
  readonly hasNext: boolean;
}

export function toCommentItemResult(comment: Comment, authorNickname: string): CommentItemResult {
  if (comment.id === null) {
    throw new Error('영속화되지 않은 댓글은 결과로 변환할 수 없습니다.');
  }
  return {
    id: comment.id,
    postId: comment.postId,
    authorId: comment.authorId,
    authorNickname,
    content: comment.content.value,
    createdAt: comment.createdAt,
    updatedAt: comment.updatedAt,
  };
}
