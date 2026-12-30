import { describe, expect, it } from 'vitest';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { CommentDomainException } from '../../../src/comment/domain/CommentDomainException.js';
import {
  COMMENT_ERROR_CATEGORIES,
  COMMENT_ERROR_DEFAULT_MESSAGES,
  CommentErrorCode,
} from '../../../src/comment/domain/CommentErrorCode.js';
import { ErrorCategory } from '../../../src/common/exception/ErrorCategory.js';
import { PostDomainException } from '../../../src/post/domain/PostDomainException.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';

describe('Comment', () => {
  const createdAt = new Date('2026-12-18T01:00:00.000Z');
  const updatedAt = new Date('2026-12-18T02:00:00.000Z');

  it('신규 최상위 댓글을 생성하면 id와 parentId가 null이고 생성·수정 시각이 동일하며 입력 Date 변경에 영향받지 않는다 (R35, R52)', () => {
    const inputDate = new Date(createdAt.getTime());
    const comment = Comment.create(10, 3, CommentContent.create('첫 댓글'), inputDate);
    inputDate.setUTCFullYear(2099);

    expect(comment.id).toBeNull();
    expect(comment.postId).toBe(10);
    expect(comment.parentId).toBeNull();
    expect(comment.authorId).toBe(3);
    expect(comment.content.value).toBe('첫 댓글');
    expect(comment.isRoot()).toBe(true);
    expect(comment.isReply()).toBe(false);
    expect(comment.canHaveReply()).toBe(true);
    expect(comment.belongsToPost(10)).toBe(true);
    expect(comment.belongsToPost(11)).toBe(false);
    expect(comment.createdAt.toISOString()).toBe('2026-12-18T01:00:00.000Z');
    expect(comment.updatedAt.toISOString()).toBe('2026-12-18T01:00:00.000Z');
  });

  it('신규 1단계 답글을 생성하면 parentId가 설정되고 답글·추가 답글 불가 상태를 판별한다 (R52, R54)', () => {
    const reply = Comment.create(10, 4, CommentContent.create('답글'), createdAt, 1);

    expect(reply.id).toBeNull();
    expect(reply.postId).toBe(10);
    expect(reply.parentId).toBe(1);
    expect(reply.authorId).toBe(4);
    expect(reply.isRoot()).toBe(false);
    expect(reply.isReply()).toBe(true);
    expect(reply.canHaveReply()).toBe(false);
    expect(reply.belongsToPost(10)).toBe(true);
    expect(reply.belongsToPost(99)).toBe(false);
  });

  it('영속화된 최상위 댓글과 답글을 복원하고 toString·toJSON으로 직렬화한다', () => {
    const rootComment = Comment.reconstitute(
      5,
      10,
      3,
      CommentContent.create('복원 댓글'),
      createdAt,
      updatedAt,
    );

    expect(rootComment.id).toBe(5);
    expect(rootComment.postId).toBe(10);
    expect(rootComment.parentId).toBeNull();
    expect(rootComment.authorId).toBe(3);
    expect(rootComment.toString()).toBe(
      'Comment(id=5, postId=10, parentId=null, authorId=3, createdAt=2026-12-18T01:00:00.000Z, updatedAt=2026-12-18T02:00:00.000Z)',
    );
    expect(rootComment.toJSON()).toEqual({
      id: 5,
      postId: 10,
      parentId: null,
      authorId: 3,
      content: '복원 댓글',
      createdAt: '2026-12-18T01:00:00.000Z',
      updatedAt: '2026-12-18T02:00:00.000Z',
    });

    const replyComment = Comment.reconstitute(
      6,
      10,
      4,
      CommentContent.create('복원 답글'),
      createdAt,
      updatedAt,
      5,
    );

    expect(replyComment.parentId).toBe(5);
    expect(replyComment.isReply()).toBe(true);
    expect(replyComment.canHaveReply()).toBe(false);
    expect(replyComment.toString()).toBe(
      'Comment(id=6, postId=10, parentId=5, authorId=4, createdAt=2026-12-18T01:00:00.000Z, updatedAt=2026-12-18T02:00:00.000Z)',
    );
    expect(replyComment.toJSON()).toEqual({
      id: 6,
      postId: 10,
      parentId: 5,
      authorId: 4,
      content: '복원 답글',
      createdAt: '2026-12-18T01:00:00.000Z',
      updatedAt: '2026-12-18T02:00:00.000Z',
    });
  });

  it('댓글 작성자 본인 여부(isOwnedBy)를 정확히 판별한다 (R36)', () => {
    const comment = Comment.reconstitute(
      1,
      10,
      3,
      CommentContent.create('댓글'),
      createdAt,
      createdAt,
    );

    expect(comment.isOwnedBy(3)).toBe(true);
    expect(comment.isOwnedBy(4)).toBe(false);
  });

  it('update는 본문과 수정 시각을 갱신하며 parentId를 유지하고 동시각 수정도 허용한다 (R38, R56)', () => {
    const comment = Comment.reconstitute(
      2,
      10,
      3,
      CommentContent.create('이전 답글'),
      createdAt,
      createdAt,
      1,
    );

    const nextDate = new Date(updatedAt.getTime());
    comment.update(CommentContent.create('수정된 답글'), nextDate);
    nextDate.setUTCFullYear(2099);

    expect(comment.content.value).toBe('수정된 답글');
    expect(comment.parentId).toBe(1);
    expect(comment.createdAt.toISOString()).toBe('2026-12-18T01:00:00.000Z');
    expect(comment.updatedAt.toISOString()).toBe('2026-12-18T02:00:00.000Z');

    comment.update(CommentContent.create('동시각 수정'), createdAt);
    expect(comment.updatedAt.toISOString()).toBe('2026-12-18T01:00:00.000Z');
  });

  it.each([0, -1, 1.5, Number.NaN, Number.MAX_SAFE_INTEGER + 1])(
    '유효하지 않은 댓글·부모 댓글·게시글·작성자 식별자(%s)를 거절한다 (R35, R52)',
    (invalidId) => {
      try {
        Comment.reconstitute(invalidId, 1, 1, CommentContent.create('댓글'), createdAt, createdAt);
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(CommentDomainException);
        expect((error as CommentDomainException).errorCode).toBe(
          CommentErrorCode.INVALID_COMMENT_ID,
        );
      }

      try {
        Comment.create(1, 1, CommentContent.create('답글'), createdAt, invalidId);
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(CommentDomainException);
        expect((error as CommentDomainException).errorCode).toBe(
          CommentErrorCode.INVALID_COMMENT_ID,
        );
      }

      try {
        Comment.reconstitute(
          10,
          1,
          1,
          CommentContent.create('답글'),
          createdAt,
          createdAt,
          invalidId,
        );
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(CommentDomainException);
        expect((error as CommentDomainException).errorCode).toBe(
          CommentErrorCode.INVALID_COMMENT_ID,
        );
      }

      try {
        Comment.create(invalidId, 1, CommentContent.create('댓글'), createdAt);
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(PostDomainException);
        expect((error as PostDomainException).errorCode).toBe(PostErrorCode.INVALID_POST_ID);
      }

      try {
        Comment.create(1, invalidId, CommentContent.create('댓글'), createdAt);
        expect.unreachable('예외가 발생해야 합니다.');
      } catch (error) {
        expect(error).toBeInstanceOf(PostDomainException);
        expect((error as PostDomainException).errorCode).toBe(PostErrorCode.INVALID_AUTHOR_ID);
      }

      expect(() =>
        Comment.reconstitute(1, invalidId, 1, CommentContent.create('댓글'), createdAt, createdAt),
      ).toThrow(PostDomainException);
      expect(() =>
        Comment.reconstitute(1, 1, invalidId, CommentContent.create('댓글'), createdAt, createdAt),
      ).toThrow(PostDomainException);
    },
  );

  it('영속화된 댓글의 parentId가 자기 자신의 id와 같으면 INVALID_COMMENT_ID로 거절한다 (R52)', () => {
    try {
      Comment.reconstitute(5, 10, 3, CommentContent.create('자기 참조'), createdAt, createdAt, 5);
      expect.unreachable('예외가 발생해야 합니다.');
    } catch (error) {
      expect(error).toBeInstanceOf(CommentDomainException);
      expect((error as CommentDomainException).errorCode).toBe(CommentErrorCode.INVALID_COMMENT_ID);
    }
  });

  it('유효하지 않은 시각 또는 생성 시각보다 이른 수정 시각을 거절한다', () => {
    const invalidDate = new Date('invalid');
    const earlierDate = new Date('2026-12-18T00:59:59.999Z');

    expect(() => Comment.create(1, 1, CommentContent.create('댓글'), invalidDate)).toThrow(
      '수정 시각은 생성 시각과 같거나 이후여야 합니다.',
    );

    expect(() =>
      Comment.reconstitute(1, 1, 1, CommentContent.create('댓글'), invalidDate, updatedAt),
    ).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');

    expect(() =>
      Comment.reconstitute(1, 1, 1, CommentContent.create('댓글'), createdAt, invalidDate),
    ).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');

    expect(() =>
      Comment.reconstitute(1, 1, 1, CommentContent.create('댓글'), createdAt, earlierDate),
    ).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');

    const comment = Comment.reconstitute(
      1,
      1,
      1,
      CommentContent.create('댓글'),
      createdAt,
      createdAt,
    );
    expect(() => {
      comment.update(CommentContent.create('수정'), earlierDate);
    }).toThrow('수정 시각은 생성 시각과 같거나 이후여야 합니다.');
  });

  it('모든 CommentErrorCode의 오류 분류·기본 메시지·커스텀 메시지를 검증한다', () => {
    expect(COMMENT_ERROR_CATEGORIES[CommentErrorCode.INVALID_COMMENT_ID]).toBe(
      ErrorCategory.INVALID_INPUT,
    );
    expect(COMMENT_ERROR_CATEGORIES[CommentErrorCode.INVALID_COMMENT_CONTENT]).toBe(
      ErrorCategory.INVALID_INPUT,
    );
    expect(COMMENT_ERROR_CATEGORIES[CommentErrorCode.INVALID_PAGINATION]).toBe(
      ErrorCategory.INVALID_INPUT,
    );
    expect(COMMENT_ERROR_CATEGORIES[CommentErrorCode.COMMENT_NOT_FOUND]).toBe(
      ErrorCategory.NOT_FOUND,
    );
    expect(COMMENT_ERROR_CATEGORIES[CommentErrorCode.COMMENT_FORBIDDEN]).toBe(
      ErrorCategory.FORBIDDEN,
    );
    expect(COMMENT_ERROR_CATEGORIES[CommentErrorCode.COMMENT_DEPTH_EXCEEDED]).toBe(
      ErrorCategory.INVALID_INPUT,
    );

    expect(COMMENT_ERROR_DEFAULT_MESSAGES[CommentErrorCode.INVALID_COMMENT_ID]).toBe(
      '댓글 식별자는 1 이상의 정수이어야 합니다.',
    );
    expect(COMMENT_ERROR_DEFAULT_MESSAGES[CommentErrorCode.INVALID_PAGINATION]).toBe(
      '페이지 번호는 0 이상, 페이지 크기는 1 이상 100 이하의 정수이어야 합니다.',
    );
    expect(COMMENT_ERROR_DEFAULT_MESSAGES[CommentErrorCode.COMMENT_NOT_FOUND]).toBe(
      '댓글을 찾을 수 없습니다.',
    );
    expect(COMMENT_ERROR_DEFAULT_MESSAGES[CommentErrorCode.COMMENT_FORBIDDEN]).toBe(
      '댓글을 수정하거나 삭제할 권한이 없습니다.',
    );
    expect(COMMENT_ERROR_DEFAULT_MESSAGES[CommentErrorCode.COMMENT_DEPTH_EXCEEDED]).toBe(
      '답글에는 추가 답글을 작성할 수 없습니다.',
    );

    const custom = new CommentDomainException(
      CommentErrorCode.COMMENT_FORBIDDEN,
      '커스텀 댓글 권한 오류',
    );
    expect(custom.message).toBe('커스텀 댓글 권한 오류');
    expect(custom.category).toBe(ErrorCategory.FORBIDDEN);
  });
});
