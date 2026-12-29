import { ErrorCategory } from '../../common/exception/ErrorCategory.js';

export const PostErrorCode = {
  INVALID_POST_ID: 'INVALID_POST_ID',
  INVALID_POST_TITLE: 'INVALID_POST_TITLE',
  INVALID_POST_CONTENT: 'INVALID_POST_CONTENT',
  INVALID_POST_VISIBILITY: 'INVALID_POST_VISIBILITY',
  INVALID_AUTHOR_ID: 'INVALID_AUTHOR_ID',
  INVALID_PAGINATION: 'INVALID_PAGINATION',
  POST_NOT_FOUND: 'POST_NOT_FOUND',
  POST_FORBIDDEN: 'POST_FORBIDDEN',
} as const;

export type PostErrorCode = (typeof PostErrorCode)[keyof typeof PostErrorCode];

export const POST_ERROR_CATEGORIES: Readonly<Record<PostErrorCode, ErrorCategory>> = {
  [PostErrorCode.INVALID_POST_ID]: ErrorCategory.INVALID_INPUT,
  [PostErrorCode.INVALID_POST_TITLE]: ErrorCategory.INVALID_INPUT,
  [PostErrorCode.INVALID_POST_CONTENT]: ErrorCategory.INVALID_INPUT,
  [PostErrorCode.INVALID_POST_VISIBILITY]: ErrorCategory.INVALID_INPUT,
  [PostErrorCode.INVALID_AUTHOR_ID]: ErrorCategory.INVALID_INPUT,
  [PostErrorCode.INVALID_PAGINATION]: ErrorCategory.INVALID_INPUT,
  [PostErrorCode.POST_NOT_FOUND]: ErrorCategory.NOT_FOUND,
  [PostErrorCode.POST_FORBIDDEN]: ErrorCategory.FORBIDDEN,
};

export const POST_ERROR_DEFAULT_MESSAGES: Readonly<Record<PostErrorCode, string>> = {
  [PostErrorCode.INVALID_POST_ID]: '게시글 식별자는 1 이상의 정수이어야 합니다.',
  [PostErrorCode.INVALID_POST_TITLE]:
    '게시글 제목은 앞뒤 공백 제거 후 1자 이상 100자 이하이어야 합니다.',
  [PostErrorCode.INVALID_POST_CONTENT]:
    '게시글 본문은 비어 있을 수 없으며 1자 이상 10,000자 이하이어야 합니다.',
  [PostErrorCode.INVALID_POST_VISIBILITY]: '게시글 공개 범위는 PUBLIC 또는 PRIVATE이어야 합니다.',
  [PostErrorCode.INVALID_AUTHOR_ID]: '작성자 식별자는 1 이상의 정수이어야 합니다.',
  [PostErrorCode.INVALID_PAGINATION]:
    '페이지 번호는 0 이상, 페이지 크기는 1 이상 100 이하의 정수이어야 합니다.',
  [PostErrorCode.POST_NOT_FOUND]: '게시글을 찾을 수 없습니다.',
  [PostErrorCode.POST_FORBIDDEN]: '게시글을 수정하거나 삭제할 권한이 없습니다.',
};
