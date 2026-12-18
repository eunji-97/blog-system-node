import { beforeEach, describe, expect, it } from 'vitest';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';

describe('InMemoryCommentRepository', () => {
  let repository: InMemoryCommentRepository;

  beforeEach(() => {
    repository = new InMemoryCommentRepository();
  });

  it('댓글을 저장·단건 조회·갱신하며 미저장 수정이 내부 상태에 누출되지 않는다', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const updatedAt = new Date('2026-12-18T02:00:00.000Z');

    const saved = await repository.save(
      Comment.create(10, 1, CommentContent.create('첫 댓글'), createdAt),
    );
    expect(saved.id).toBe(1);

    saved.update(CommentContent.create('미저장 댓글'), updatedAt);
    expect((await repository.findById(1))?.content.value).toBe('첫 댓글');

    const updated = await repository.save(saved);
    expect(updated.content.value).toBe('미저장 댓글');
    expect(updated.updatedAt.toISOString()).toBe('2026-12-18T02:00:00.000Z');
    expect(await repository.findById(999)).toBeNull();
  });

  it('특정 게시글의 댓글만 createdAt ASC, id ASC 작성순으로 페이징 조회한다 (R37)', async () => {
    const t1 = new Date('2026-12-18T01:00:00.000Z');
    const t2 = new Date('2026-12-18T02:00:00.000Z');

    await repository.save(Comment.create(10, 1, CommentContent.create('댓글1'), t1));
    await repository.save(Comment.create(10, 2, CommentContent.create('댓글2'), t1));
    await repository.save(Comment.create(20, 1, CommentContent.create('다른 글 댓글'), t1));
    await repository.save(Comment.create(10, 1, CommentContent.create('댓글3'), t2));

    const page1 = await repository.findPageByPostId(10, { page: 1, size: 2 });
    expect(page1.totalElements).toBe(3);
    expect(page1.items.map((item) => item.id)).toEqual([1, 2]);

    const page2 = await repository.findPageByPostId(10, { page: 2, size: 2 });
    expect(page2.totalElements).toBe(3);
    expect(page2.items.map((item) => item.id)).toEqual([4]);

    const emptyPage = await repository.findPageByPostId(10, { page: 3, size: 2 });
    expect(emptyPage.items).toEqual([]);
  });

  it('단건 하드 삭제, 게시글별 일괄 삭제, clear 초기화를 수행한다 (R38, R39)', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    await repository.save(Comment.create(10, 1, CommentContent.create('댓글1'), createdAt));
    await repository.save(Comment.create(10, 2, CommentContent.create('댓글2'), createdAt));
    await repository.save(Comment.create(20, 1, CommentContent.create('다른 글 댓글'), createdAt));

    expect(await repository.deleteById(1)).toBe(true);
    expect(await repository.deleteById(1)).toBe(false);

    expect(await repository.deleteAllByPostId(10)).toBe(1);
    expect(await repository.deleteAllByPostId(10)).toBe(0);
    expect((await repository.findPageByPostId(20, { page: 1, size: 10 })).totalElements).toBe(1);

    repository.clear();
    const afterClear = await repository.save(
      Comment.create(10, 1, CommentContent.create('재시작'), createdAt),
    );
    expect(afterClear.id).toBe(1);
  });
});
