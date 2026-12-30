import { ErrorCategory } from '../../common/exception/ErrorCategory.js';

export const CommentErrorCode = {
  INVALID_COMMENT_ID: 'INVALID_COMMENT_ID',
  INVALID_COMMENT_CONTENT: 'INVALID_COMMENT_CONTENT',
  INVALID_PAGINATION: 'INVALID_PAGINATION',
  COMMENT_NOT_FOUND: 'COMMENT_NOT_FOUND',
  COMMENT_FORBIDDEN: 'COMMENT_FORBIDDEN',
  COMMENT_DEPTH_EXCEEDED: 'COMMENT_DEPTH_EXCEEDED',
} as const;

export type CommentErrorCode = (typeof CommentErrorCode)[keyof typeof CommentErrorCode];

export const COMMENT_ERROR_CATEGORIES: Readonly<Record<CommentErrorCode, ErrorCategory>> = {
  [CommentErrorCode.INVALID_COMMENT_ID]: ErrorCategory.INVALID_INPUT,
  [CommentErrorCode.INVALID_COMMENT_CONTENT]: ErrorCategory.INVALID_INPUT,
  [CommentErrorCode.INVALID_PAGINATION]: ErrorCategory.INVALID_INPUT,
  [CommentErrorCode.COMMENT_NOT_FOUND]: ErrorCategory.NOT_FOUND,
  [CommentErrorCode.COMMENT_FORBIDDEN]: ErrorCategory.FORBIDDEN,
  [CommentErrorCode.COMMENT_DEPTH_EXCEEDED]: ErrorCategory.INVALID_INPUT,
};

export const COMMENT_ERROR_DEFAULT_MESSAGES: Readonly<Record<CommentErrorCode, string>> = {
  [CommentErrorCode.INVALID_COMMENT_ID]: '댓글 식별자는 1 이상의 정수이어야 합니다.',
  [CommentErrorCode.INVALID_COMMENT_CONTENT]:
    '댓글 본문은 비어 있을 수 없으며 1자 이상 1,000자 이하이어야 합니다.',
  [CommentErrorCode.INVALID_PAGINATION]:
    '페이지 번호는 0 이상, 페이지 크기는 1 이상 100 이하의 정수이어야 합니다.',
  [CommentErrorCode.COMMENT_NOT_FOUND]: '댓글을 찾을 수 없습니다.',
  [CommentErrorCode.COMMENT_FORBIDDEN]: '댓글을 수정하거나 삭제할 권한이 없습니다.',
  [CommentErrorCode.COMMENT_DEPTH_EXCEEDED]: '답글에는 추가 답글을 작성할 수 없습니다.',
};
