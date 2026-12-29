import { type CommentItemResult, type CommentPageResult } from '../application/CommentResult.js';

export interface CommentItemResponse {
  readonly id: number;
  readonly postId: number;
  readonly authorId: number;
  readonly authorNickname: string;
  readonly content: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface CommentPageResponse {
  readonly items: readonly CommentItemResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
  readonly hasNext: boolean;
}

export function toCommentItemResponse(result: CommentItemResult): CommentItemResponse {
  return {
    id: result.id,
    postId: result.postId,
    authorId: result.authorId,
    authorNickname: result.authorNickname,
    content: result.content,
    createdAt: result.createdAt.toISOString(),
    updatedAt: result.updatedAt.toISOString(),
  };
}

export function toCommentPageResponse(result: CommentPageResult): CommentPageResponse {
  return {
    items: result.items.map(toCommentItemResponse),
    page: result.page,
    size: result.size,
    totalElements: result.totalElements,
    totalPages: result.totalPages,
    hasNext: result.hasNext,
  };
}
