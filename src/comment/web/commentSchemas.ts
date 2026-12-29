import { z } from 'zod';
import { CommentService } from '../application/CommentService.js';
import { CommentContent } from '../domain/CommentContent.js';

const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;
const NON_NEGATIVE_INTEGER_PATTERN = /^(0|[1-9]\d*)$/;

const commentContentSchema = z
  .string({ error: '댓글 본문은 비어 있을 수 없습니다.' })
  .refine(
    (value) =>
      value.trim().length >= CommentContent.MIN_LENGTH && value.length <= CommentContent.MAX_LENGTH,
    {
      error: '댓글 본문은 비어 있을 수 없으며 1자 이상 1,000자 이하이어야 합니다.',
    },
  );

export const postCommentsParamSchema = z.object({
  postId: z
    .string({ error: '게시글 식별자는 1 이상의 정수이어야 합니다.' })
    .regex(POSITIVE_INTEGER_PATTERN, '게시글 식별자는 1 이상의 정수이어야 합니다.')
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value), {
      error: '게시글 식별자는 1 이상의 정수이어야 합니다.',
    }),
});

export type PostCommentsParam = z.infer<typeof postCommentsParamSchema>;

export const commentIdParamSchema = z.object({
  commentId: z
    .string({ error: '댓글 식별자는 1 이상의 정수이어야 합니다.' })
    .regex(POSITIVE_INTEGER_PATTERN, '댓글 식별자는 1 이상의 정수이어야 합니다.')
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value), {
      error: '댓글 식별자는 1 이상의 정수이어야 합니다.',
    }),
});

export type CommentIdParam = z.infer<typeof commentIdParamSchema>;

export const listCommentsQuerySchema = z.object({
  page: z
    .string({ error: '페이지 번호는 0 이상의 정수이어야 합니다.' })
    .regex(NON_NEGATIVE_INTEGER_PATTERN, '페이지 번호는 0 이상의 정수이어야 합니다.')
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value), {
      error: '페이지 번호는 0 이상의 정수이어야 합니다.',
    })
    .optional()
    .transform((value) => value ?? CommentService.DEFAULT_PAGE),
  size: z
    .string({ error: '페이지 크기는 1 이상 100 이하의 정수이어야 합니다.' })
    .regex(POSITIVE_INTEGER_PATTERN, '페이지 크기는 1 이상 100 이하의 정수이어야 합니다.')
    .transform((value) => Number(value))
    .refine(
      (value) =>
        Number.isSafeInteger(value) &&
        value >= CommentService.MIN_SIZE &&
        value <= CommentService.MAX_SIZE,
      {
        error: '페이지 크기는 1 이상 100 이하의 정수이어야 합니다.',
      },
    )
    .optional()
    .transform((value) => value ?? CommentService.DEFAULT_SIZE),
});

export type ListCommentsQuery = z.infer<typeof listCommentsQuerySchema>;

export const createCommentRequestSchema = z.object({
  content: commentContentSchema,
});

export type CreateCommentRequest = z.infer<typeof createCommentRequestSchema>;

export const updateCommentRequestSchema = z.object({
  content: commentContentSchema,
});

export type UpdateCommentRequest = z.infer<typeof updateCommentRequestSchema>;
