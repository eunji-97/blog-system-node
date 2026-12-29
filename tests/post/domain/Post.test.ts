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
import { PostVisibility } from '../../../src/post/domain/PostVisibility.js';

describe('Post', () => {
  const createdAt = new Date('2026-12-17T01:00:00.000Z');
  const updatedAt = new Date('2026-12-17T02:00:00.000Z');

  it('신규 게시글을 생성하면 id가 null이고 기본 공개 범위는 PUBLIC이며 입력 Date 변경에 영향받지 않는다 (R29, R47)', () => {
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
    expect(post.visibility).toBe(PostVisibility.PUBLIC);
    expect(post.isPublic()).toBe(true);
    expect(post.isPrivate()).toBe(false);
    expect(post.createdAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
    expect(post.updatedAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
  });

  it('비공개(PRIVATE) 신규 게시글을 생성하고 열람 권한(isVisibleTo)을 검증한다 (R46, R50)', () => {
    const privatePost = Post.create(
      7,
      PostTitle.create('비공개 제목'),
      PostContent.create('비공개 본문'),
      createdAt,
      PostVisibility.PRIVATE,
    );

    expect(privatePost.visibility).toBe(PostVisibility.PRIVATE);
    expect(privatePost.isPublic()).toBe(false);
    expect(privatePost.isPrivate()).toBe(true);
    expect(privatePost.isVisibleTo(7)).toBe(true);
    expect(privatePost.isVisibleTo(8)).toBe(false);
    expect(privatePost.isVisibleTo(undefined)).toBe(false);

    const publicPost = Post.create(
      7,
      PostTitle.create('공개 제목'),
      PostContent.create('공개 본문'),
      createdAt,
      PostVisibility.PUBLIC,
    );
    expect(publicPost.isVisibleTo(undefined)).toBe(true);
    expect(publicPost.isVisibleTo(8)).toBe(true);
    expect(publicPost.isVisibleTo(7)).toBe(true);
  });

  it('영속화된 게시글을 복원하고 toString·toJSON으로 직렬화한다', () => {
    const defaultRestored = Post.reconstitute(
      12,
      7,
      PostTitle.create('복원 제목'),
      PostContent.create('복원 본문'),
      createdAt,
      updatedAt,
    );

    expect(defaultRestored.id).toBe(12);
    expect(defaultRestored.authorId).toBe(7);
    expect(defaultRestored.visibility).toBe(PostVisibility.PUBLIC);
    expect(defaultRestored.createdAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
    expect(defaultRestored.updatedAt.toISOString()).toBe('2026-12-17T02:00:00.000Z');
    expect(defaultRestored.toString()).toBe(
      'Post(id=12, authorId=7, title=복원 제목, visibility=PUBLIC, createdAt=2026-12-17T01:00:00.000Z, updatedAt=2026-12-17T02:00:00.000Z)',
    );
    expect(defaultRestored.toJSON()).toEqual({
      id: 12,
      authorId: 7,
      title: '복원 제목',
      content: '복원 본문',
      visibility: 'PUBLIC',
      createdAt: '2026-12-17T01:00:00.000Z',
      updatedAt: '2026-12-17T02:00:00.000Z',
    });

    const privateRestored = Post.reconstitute(
      13,
      7,
      PostTitle.create('비공개 복원'),
      PostContent.create('비공개 본문'),
      createdAt,
      updatedAt,
      PostVisibility.PRIVATE,
    );
    expect(privateRestored.visibility).toBe(PostVisibility.PRIVATE);
    expect(privateRestored.isPrivate()).toBe(true);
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

  it('update는 공개 범위 생략 시 기존 값을 유지하고 전달 시 갱신한다 (R32, R47)', () => {
    const post = Post.reconstitute(
      1,
      10,
      PostTitle.create('이전 제목'),
      PostContent.create('이전 본문'),
      createdAt,
      createdAt,
      PostVisibility.PRIVATE,
    );

    const nextDate = new Date(updatedAt.getTime());
    post.update(PostTitle.create('수정 제목'), PostContent.create('수정 본문'), nextDate);
    nextDate.setUTCFullYear(2099);

    expect(post.title.value).toBe('수정 제목');
    expect(post.content.value).toBe('수정 본문');
    expect(post.visibility).toBe(PostVisibility.PRIVATE);
    expect(post.createdAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
    expect(post.updatedAt.toISOString()).toBe('2026-12-17T02:00:00.000Z');

    post.update(
      PostTitle.create('공개 전환 제목'),
      PostContent.create('공개 전환 본문'),
      createdAt,
      PostVisibility.PUBLIC,
    );
    expect(post.visibility).toBe(PostVisibility.PUBLIC);
    expect(post.updatedAt.toISOString()).toBe('2026-12-17T01:00:00.000Z');
  });

  it('허용되지 않은 공개 범위로 생성·복원·수정하면 INVALID_POST_VISIBILITY로 거절하고 상태를 유지한다 (R46)', () => {
    const invalidVisibility = 'SECRET' as unknown as PostVisibility;

    expect(() =>
      Post.create(
        1,
        PostTitle.create('제목'),
        PostContent.create('본문'),
        createdAt,
        invalidVisibility,
      ),
    ).toThrow(PostDomainException);

    try {
      Post.reconstitute(
        1,
        1,
        PostTitle.create('제목'),
        PostContent.create('본문'),
        createdAt,
        createdAt,
        invalidVisibility,
      );
      expect.unreachable('예외가 발생해야 합니다.');
    } catch (error) {
      expect(error).toBeInstanceOf(PostDomainException);
      expect((error as PostDomainException).errorCode).toBe(PostErrorCode.INVALID_POST_VISIBILITY);
    }

    const post = Post.reconstitute(
      1,
      1,
      PostTitle.create('기존 제목'),
      PostContent.create('기존 본문'),
      createdAt,
      createdAt,
      PostVisibility.PUBLIC,
    );
    try {
      post.update(
        PostTitle.create('변경 시도'),
        PostContent.create('변경 본문'),
        updatedAt,
        invalidVisibility,
      );
      expect.unreachable('예외가 발생해야 합니다.');
    } catch (error) {
      expect(error).toBeInstanceOf(PostDomainException);
      expect((error as PostDomainException).errorCode).toBe(PostErrorCode.INVALID_POST_VISIBILITY);
    }
    expect(post.title.value).toBe('기존 제목');
    expect(post.content.value).toBe('기존 본문');
    expect(post.visibility).toBe(PostVisibility.PUBLIC);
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
    expect(POST_ERROR_CATEGORIES[PostErrorCode.INVALID_POST_VISIBILITY]).toBe(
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
    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.INVALID_POST_VISIBILITY]).toBe(
      '게시글 공개 범위는 PUBLIC 또는 PRIVATE이어야 합니다.',
    );
    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.INVALID_AUTHOR_ID]).toBe(
      '작성자 식별자는 1 이상의 정수이어야 합니다.',
    );
    expect(POST_ERROR_DEFAULT_MESSAGES[PostErrorCode.INVALID_PAGINATION]).toBe(
      '페이지 번호는 0 이상, 페이지 크기는 1 이상 100 이하의 정수이어야 합니다.',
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
