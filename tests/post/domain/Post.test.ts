import { describe, expect, it } from 'vitest';
import { ErrorCategory } from '../../../src/common/exception/ErrorCategory.js';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostDomainException } from '../../../src/post/domain/PostDomainException.js';
import {
  POST_ERROR_CATEGORIES,
  POST_ERROR_DEFAULT_MESSAGES,
  PostErrorCode,
} from '../../../src/post/domain/PostErrorCode.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';

describe('Post', () => {
  const createdAt = new Date('2026-12-17T01:00:00.000Z');
  const updatedAt = new Date('2026-12-17T02:00:00.000Z');

  it('신규 게시글을 생성하면 id가 null이고 생성·수정 시각이 동일하며 입력 Date 변경에 영향받지 않는다 (R29)', () => {
    const inputDate = new Date(createdAt.getTime());
    const post = Post.create(
      7,
      PostTitle.create('새 제목'),
      PostContent.create('새 본문'),
      inputDate,
    );
    inputDate.setUTCFullYear(2099);

    expect(post.id).toBeNull();
    expect(post.authorId).toBe(7);
    expect(post.title.value).toBe('새 제목');
    expect(post.content.value).toBe('새 본문');
    expect(post.createdAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
    expect(post.updatedAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
  });

  it('영속화된 게시글을 복원하고 toString·toJSON으로 직렬화한다', () => {
    const post = Post.reconstitute(
      12,
      7,
      PostTitle.create('복원 제목'),
      PostContent.create('복원 본문'),
      createdAt,
      updatedAt,
    );

    expect(post.id).toBe(12);
    expect(post.authorId).toBe(7);
    expect(post.createdAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
    expect(post.updatedAt.toISOString()).toBe('2026-12-17T02:00:00.000Z');
    expect(post.toString()).toBe(
      'Post(id=12, authorId=7, title=복원 제목, createdAt=2026-12-17T01:00:00.000Z, updatedAt=2026-12-17T02:00:00.000Z)',
    );
    expect(post.toJSON()).toEqual({
      id: 12,
      authorId: 7,
      title: '복원 제목',
      content: '복원 본문',
      createdAt: '2026-12-17T01:00:00.000Z',
      updatedAt: '2026-12-17T02:00:00.000Z',
    });
  });

  it('작성자 본인 여부(isOwnedBy)를 정확히 판별한다 (R30)', () => {
    const post = Post.reconstitute(
      1,
      10,
      PostTitle.create('제목'),
      PostContent.create('본문'),
      createdAt,
      createdAt,
    );

    expect(post.isOwnedBy(10)).toBe(true);
    expect(post.isOwnedBy(11)).toBe(false);
  });

  it('update는 제목·본문·수정 시각을 갱신하며 생성 시각과 동일한 수정 시각도 허용한다 (R32)', () => {
    const post = Post.reconstitute(
      1,
      10,
      PostTitle.create('이전 제목'),
      PostContent.create('이전 본문'),
      createdAt,
      createdAt,
    );

    const nextDate = new Date(updatedAt.getTime());
    post.update(PostTitle.create('수정 제목'), PostContent.create('수정 본문'), nextDate);
    nextDate.setUTCFullYear(2099);

    expect(post.title.value).toBe('수정 제목');
    expect(post.content.value).toBe('수정 본문');
    expect(post.createdAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
    expect(post.updatedAt.toISOString()).toBe('2026-12-17T02:00:00.000Z');

    post.update(
      PostTitle.create('같은 시각 제목'),
      PostContent.create('같은 시각 본문'),
      createdAt,
    );
    expect(post.updatedAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
  });

  it.each([0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    '유효하지 않은 작성자 식별자(%s)를 INVALID_AUTHOR_ID로 거절한다 (R29)',
    (invalidAuthorId) => {
      expect(() =>
        Post.create(
          invalidAuthorId,
          PostTitle.create('제목'),
          PostContent.create('본문'),
          createdAt,
        ),
      ).toThrow(PostDomainException);

      try {
        Post.reconstitute(
          1,
          invalidAuthorId,
          PostTitle.create('제목'),
          PostContent.create('본문'),
          createdAt,
          createdAt,
        );
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(PostDomainException);
        expect((error as PostDomainException).errorCode).toBe(PostErrorCode.INVALID_AUTHOR_ID);
      }
    },
  );

  it.each([0, -5, 2.3, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    '유효하지 않은 게시글 식별자(%s)를 INVALID_POST_ID로 거절한다',
    (invalidPostId) => {
      try {
        Post.reconstitute(
          invalidPostId,
          1,
          PostTitle.create('제목'),
          PostContent.create('본문'),
          createdAt,
          createdAt,
        );
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(PostDomainException);
        expect((error as PostDomainException).errorCode).toBe(PostErrorCode.INVALID_POST_ID);
      }
    },
  );

  it('유효하지 않은 시각 또는 생성 시각보다 이른 수정 시각을 거절한다', () => {
    const invalidDate = new Date('invalid');
    const earlierDate = new Date('2026-12-17T00:59:59.999Z');

    expect(() =>
      Post.create(1, PostTitle.create('제목'), PostContent.create('본문'), invalidDate),
    ).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');

    expect(() =>
      Post.reconstitute(
        1,
        1,
        PostTitle.create('제목'),
        PostContent.create('본문'),
        invalidDate,
        updatedAt,
      ),
    ).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');

    expect(() =>
      Post.reconstitute(
        1,
        1,
        PostTitle.create('제목'),
        PostContent.create('본문'),
        createdAt,
        invalidDate,
      ),
    ).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');

    expect(() =>
      Post.reconstitute(
        1,
        1,
        PostTitle.create('제목'),
        PostContent.create('본문'),
        createdAt,
        earlierDate,
      ),
    ).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');

    const post = Post.reconstitute(
      1,
      1,
      PostTitle.create('제목'),
      PostContent.create('본문'),
      createdAt,
      createdAt,
    );
    expect(() => {
      post.update(PostTitle.create('제목2'), PostContent.create('본문2'), earlierDate);
    }).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');
  });

  it('모든 PostErrorCode의 오류 분류·기본 메시지·커스텀 메시지를 검증한다', () => {
    expect(POST_ERROR_CATEGORIES[PostErrorCode.INVALID_POST_ID]).toBe(ErrorCategory.INVALID_INPUT);
    expect(POST_ERROR_CATEGORIES[PostErrorCode.INVALID_POST_TITLE]).toBe(
      ErrorCategory.INVALID_INPUT,
    );
    expect(POST_ERROR_CATEGORIES[PostErrorCode.INVALID_POST_CONTENT]).toBe(
      ErrorCategory.INVALID_INPUT,
    );
    expect(POST_ERROR_CATEGORIES[PostErrorCode.INVALID_AUTHOR_ID]).toBe(
      ErrorCategory.INVALID_INPUT,
    );
    expect(POST_ERROR_CATEGORIES[PostErrorCode.INVALID_PAGINATION]).toBe(
      ErrorCategory.INVALID_INPUT,
    );
    expect(POST_ERROR_CATEGORIES[PostErrorCode.POST_NOT_FOUND]).toBe(ErrorCategory.NOT_FOUND);
    expect(POST_ERROR_CATEGORIES[PostErrorCode.POST_FORBIDDEN]).toBe(ErrorCategory.FORBIDDEN);

    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.INVALID_POST_ID]).toBe(
      '게시글 식별자는 1 이상의 정수이어야 합니다.',
    );
    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.INVALID_AUTHOR_ID]).toBe(
      '작성자 식별자는 1 이상의 정수이어야 합니다.',
    );
    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.INVALID_PAGINATION]).toBe(
      '페이지 번호는 1 이상, 페이지 크기는 1 이상 50 이하의 정수이어야 합니다.',
    );
    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.POST_NOT_FOUND]).toBe(
      '게시글을 찾을 수 없습니다.',
    );
    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.POST_FORBIDDEN]).toBe(
      '게시글을 수정하거나 삭제할 권한이 없습니다.',
    );

    const custom = new PostDomainException(PostErrorCode.POST_FORBIDDEN, '커스텀 권한 오류');
    expect(custom.message).toBe('커스텀 권한 오류');
    expect(custom.category).toBe(ErrorCategory.FORBIDDEN);
  });
});
