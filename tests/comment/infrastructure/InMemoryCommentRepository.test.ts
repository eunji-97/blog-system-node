import { beforeEach, describe, expect, it } from 'vitest';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';

describe('InMemoryCommentRepository', () => {
  let repository: InMemoryCommentRepository;

  beforeEach(() => {
    repository = new InMemoryCommentRepository();
  });

  it('최상위 댓글과 답글을 저장·단건 조회·갱신하며 미저장 수정이 내부 상태에 누출되지 않는다', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const updatedAt = new Date('2026-12-18T02:00:00.000Z');

    const root = await repository.save(
      Comment.create(10, 1, CommentContent.create('첫 댓글'), createdAt),
    );
    expect(root.id).toBe(1);
    expect(root.parentId).toBeNull();

    const reply = await repository.save(
      Comment.create(10, 2, CommentContent.create('첫 답글'), createdAt, root.id),
    );
    expect(reply.id).toBe(2);
    expect(reply.parentId).toBe(1);

    reply.update(CommentContent.create('미저장 답글'), updatedAt);
    expect((await repository.findById(2))?.content.value).toBe('첫 답글');

    const updated = await repository.save(reply);
    expect(updated.content.value).toBe('미저장 답글');
    expect(updated.parentId).toBe(1);
    expect(updated.updatedAt.toISOString()).toBe('2026-12-18T02:00:00.000Z');
    expect(await repository.findById(999)).toBeNull();
  });

  it('특정 게시글의 최상위 댓글만 작성순 페이징 조회하고 답글은 부모 식별자 목록으로 일괄 조회한다 (R37, R55)', async () => {
    const t1 = new Date('2026-12-18T01:00:00.000Z');
    const t2 = new Date('2026-12-18T02:00:00.000Z');
    const t3 = new Date('2026-12-18T03:00:00.000Z');

    const root1 = await repository.save(Comment.create(10, 1, CommentContent.create('댓글1'), t1));
    const root2 = await repository.save(Comment.create(10, 2, CommentContent.create('댓글2'), t1));
    await repository.save(Comment.create(20, 1, CommentContent.create('다른 글 댓글'), t1));
    const root3 = await repository.save(Comment.create(10, 1, CommentContent.create('댓글3'), t2));
    const reply1B = await repository.save(
      Comment.create(10, 3, CommentContent.create('댓글1-답글B'), t3, root1.id),
    );
    const reply1A = await repository.save(
      Comment.create(10, 4, CommentContent.create('댓글1-답글A'), t2, root1.id),
    );
    const reply2A = await repository.save(
      Comment.create(10, 5, CommentContent.create('댓글2-답글A'), t2, root2.id),
    );

    const page0 = await repository.findRootPageByPostId(10, { page: 0, size: 2 });
    expect(page0.totalElements).toBe(3);
    expect(page0.items.map((item) => item.id)).toEqual([root1.id, root2.id]);

    const page1 = await repository.findRootPageByPostId(10, { page: 1, size: 2 });
    expect(page1.totalElements).toBe(3);
    expect(page1.items.map((item) => item.id)).toEqual([root3.id]);

    const emptyPage = await repository.findRootPageByPostId(10, { page: 2, size: 2 });
    expect(emptyPage.items).toEqual([]);

    expect(await repository.findRepliesByParentIds([])).toEqual([]);
    const replies = await repository.findRepliesByParentIds([root1.id ?? 0, root2.id ?? 0]);
    expect(replies.map((item) => item.id)).toEqual([reply1A.id, reply2A.id, reply1B.id]);
    expect(replies.map((item) => item.parentId)).toEqual([root1.id, root2.id, root1.id]);
  });

  it('단건 삭제, 부모별 하위 답글 삭제, 게시글별 전체 삭제, clear 초기화를 수행한다 (R38, R39, R57)', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const root1 = await repository.save(
      Comment.create(10, 1, CommentContent.create('댓글1'), createdAt),
    );
    await repository.save(
      Comment.create(10, 2, CommentContent.create('댓글1-답글1'), createdAt, root1.id),
    );
    await repository.save(
      Comment.create(10, 3, CommentContent.create('댓글1-답글2'), createdAt, root1.id),
    );
    const root2 = await repository.save(
      Comment.create(10, 2, CommentContent.create('댓글2'), createdAt),
    );
    await repository.save(
      Comment.create(10, 3, CommentContent.create('댓글2-답글1'), createdAt, root2.id),
    );
    await repository.save(Comment.create(20, 1, CommentContent.create('다른 글 댓글'), createdAt));

    expect(await repository.deleteAllByParentId(root1.id ?? 0)).toBe(2);
    expect(await repository.deleteAllByParentId(root1.id ?? 0)).toBe(0);
    expect(await repository.deleteById(root1.id ?? 0)).toBe(true);
    expect(await repository.deleteById(root1.id ?? 0)).toBe(false);

    // root2와 그 답글 1건(총 2건)이 게시글 10에 남아 있어 deleteAllByPostId로 일괄 삭제됨
    expect(await repository.deleteAllByPostId(10)).toBe(2);
    expect(await repository.deleteAllByPostId(10)).toBe(0);
    expect((await repository.findRootPageByPostId(20, { page: 0, size: 10 })).totalElements).toBe(
      1,
    );

    repository.clear();
    const afterClear = await repository.save(
      Comment.create(10, 1, CommentContent.create('재시작'), createdAt),
    );
    expect(afterClear.id).toBe(1);
  });
});
