import { z } from 'zod';
import { PostService } from '../application/PostService.js';
import { PostContent } from '../domain/PostContent.js';
import { PostTitle } from '../domain/PostTitle.js';
import { PostVisibility } from '../domain/PostVisibility.js';

const POSITIVE_INTEGER_PATTERN = /^[1-9]\d*$/;
const NON_NEGATIVE_INTEGER_PATTERN = /^(0|[1-9]\d*)$/;

const postTitleSchema = z.string({ error: '게시글 제목은 비어 있을 수 없습니다.' }).refine(
  (value) => {
    const trimmedLength = value.trim().length;
    return trimmedLength >= PostTitle.MIN_LENGTH && trimmedLength <= PostTitle.MAX_LENGTH;
  },
  {
    error: '게시글 제목은 앞뒤 공백 제거 후 1자 이상 100자 이하이어야 합니다.',
  },
);

const postContentSchema = z
  .string({ error: '게시글 본문은 비어 있을 수 없습니다.' })
  .refine(
    (value) =>
      value.trim().length >= PostContent.MIN_LENGTH && value.length <= PostContent.MAX_LENGTH,
    {
      error: '게시글 본문은 비어 있을 수 없으며 1자 이상 10,000자 이하이어야 합니다.',
    },
  );

const postVisibilitySchema = z.enum([PostVisibility.PUBLIC, PostVisibility.PRIVATE], {
  error: '게시글 공개 범위는 PUBLIC 또는 PRIVATE이어야 합니다.',
});

export const postIdParamSchema = z.object({
  postId: z
    .string({ error: '게시글 식별자는 1 이상의 정수이어야 합니다.' })
    .regex(POSITIVE_INTEGER_PATTERN, '게시글 식별자는 1 이상의 정수이어야 합니다.')
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value), {
      error: '게시글 식별자는 1 이상의 정수이어야 합니다.',
    }),
});

export type PostIdParam = z.infer<typeof postIdParamSchema>;

export const listPostsQuerySchema = z.object({
  page: z
    .string({ error: '페이지 번호는 0 이상의 정수이어야 합니다.' })
    .regex(NON_NEGATIVE_INTEGER_PATTERN, '페이지 번호는 0 이상의 정수이어야 합니다.')
    .transform((value) => Number(value))
    .refine((value) => Number.isSafeInteger(value), {
      error: '페이지 번호는 0 이상의 정수이어야 합니다.',
    })
    .optional()
    .transform((value) => value ?? PostService.DEFAULT_PAGE),
  size: z
    .string({ error: '페이지 크기는 1 이상 100 이하의 정수이어야 합니다.' })
    .regex(POSITIVE_INTEGER_PATTERN, '페이지 크기는 1 이상 100 이하의 정수이어야 합니다.')
    .transform((value) => Number(value))
    .refine(
      (value) =>
        Number.isSafeInteger(value) &&
        value >= PostService.MIN_SIZE &&
        value <= PostService.MAX_SIZE,
      {
        error: '페이지 크기는 1 이상 100 이하의 정수이어야 합니다.',
      },
    )
    .optional()
    .transform((value) => value ?? PostService.DEFAULT_SIZE),
});

export type ListPostsQuery = z.infer<typeof listPostsQuerySchema>;

export const listMyPostsQuerySchema = listPostsQuerySchema.extend({
  visibility: postVisibilitySchema.optional(),
});

export type ListMyPostsQuery = z.infer<typeof listMyPostsQuerySchema>;

export const createPostRequestSchema = z.object({
  title: postTitleSchema,
  content: postContentSchema,
  visibility: postVisibilitySchema.optional(),
});

export type CreatePostRequest = z.infer<typeof createPostRequestSchema>;

export const updatePostRequestSchema = z.object({
  title: postTitleSchema,
  content: postContentSchema,
  visibility: postVisibilitySchema.optional(),
});

export type UpdatePostRequest = z.infer<typeof updatePostRequestSchema>;
