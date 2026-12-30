import { describe, expect, it } from 'vitest';
import { CommentDeletionEventListener } from '../../../src/comment/application/CommentDeletionEventListener.js';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';

describe('CommentDeletionEventListener', () => {
  it('PostDeletedEvent 수신 시 해당 게시글의 댓글만 일괄 삭제하고 다른 게시글 댓글은 유지한다 (R39)', async () => {
    const repository = new InMemoryCommentRepository();
    const listener = new CommentDeletionEventListener(repository);
    const now = new Date('2026-12-18T01:00:00.000Z');

    await repository.save(Comment.create(10, 1, CommentContent.create('글10 댓글1'), now));
    await repository.save(Comment.create(10, 2, CommentContent.create('글10 댓글2'), now));
    await repository.save(Comment.create(20, 1, CommentContent.create('글20 댓글1'), now));

    await listener.publish({ postId: 10 });

    expect((await repository.findRootPageByPostId(10, { page: 0, size: 10 })).totalElements).toBe(
      0,
    );
    expect((await repository.findRootPageByPostId(20, { page: 0, size: 10 })).totalElements).toBe(
      1,
    );
  });
});
