import {
  type PostDetailResult,
  type PostPageResult,
  type PostSummaryResult,
} from '../application/PostResult.js';

export interface PostDetailResponse {
  readonly id: number;
  readonly authorId: number;
  readonly authorNickname: string;
  readonly title: string;
  readonly content: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PostSummaryResponse {
  readonly id: number;
  readonly authorId: number;
  readonly authorNickname: string;
  readonly title: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PostPageResponse {
  readonly items: readonly PostSummaryResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
}

export function toPostDetailResponse(result: PostDetailResult): PostDetailResponse {
  return {
    id: result.id,
    authorId: result.authorId,
    authorNickname: result.authorNickname,
    title: result.title,
    content: result.content,
    createdAt: result.createdAt.toISOString(),
    updatedAt: result.updatedAt.toISOString(),
  };
}

export function toPostSummaryResponse(result: PostSummaryResult): PostSummaryResponse {
  return {
    id: result.id,
    authorId: result.authorId,
    authorNickname: result.authorNickname,
    title: result.title,
    createdAt: result.createdAt.toISOString(),
    updatedAt: result.updatedAt.toISOString(),
  };
}

export function toPostPageResponse(result: PostPageResult): PostPageResponse {
  return {
    items: result.items.map(toPostSummaryResponse),
    page: result.page,
    size: result.size,
    totalElements: result.totalElements,
    totalPages: result.totalPages,
  };
}
