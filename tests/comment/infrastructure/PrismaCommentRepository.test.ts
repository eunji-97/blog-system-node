import { type PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { PrismaCommentRepository } from '../../../src/comment/infrastructure/PrismaCommentRepository.js';

function createMockPrisma() {
  const commentRecord = {
    create: vi.fn(),
    update: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    deleteMany: vi.fn(),
  };
  return {
    prisma: { commentRecord } as unknown as PrismaClient,
    commentRecord,
  };
}

describe('PrismaCommentRepository (unit)', () => {
  const createdAt = new Date('2026-12-18T01:00:00.000Z');
  const updatedAt = new Date('2026-12-18T02:00:00.000Z');

  it('신규 저장(create), 갱신(update), 단건 조회(findById)를 parentId 포함 도메인 Comment로 변환한다', async () => {
    const { prisma, commentRecord } = createMockPrisma();
    const createdRecord = {
      id: 7,
      postId: 10,
      parentId: 2,
      authorId: 3,
      content: '프리즈마 답글',
      createdAt,
      updatedAt: createdAt,
    };
    const updatedRecord = {
      ...createdRecord,
      content: '수정 답글',
      updatedAt,
    };

    commentRecord.create.mockResolvedValueOnce(createdRecord);
    commentRecord.update.mockResolvedValueOnce(updatedRecord);
    commentRecord.findUnique.mockResolvedValueOnce(updatedRecord).mockResolvedValueOnce(null);

    const repository = new PrismaCommentRepository(prisma);
    const saved = await repository.save(
      Comment.create(10, 3, CommentContent.create('프리즈마 답글'), createdAt, 2),
    );
    expect(saved.id).toBe(7);
    expect(saved.parentId).toBe(2);
    expect(commentRecord.create).toHaveBeenCalledWith({
      data: {
        postId: 10,
        parentId: 2,
        authorId: 3,
        content: '프리즈마 답글',
        createdAt,
        updatedAt: createdAt,
      },
    });

    saved.update(CommentContent.create('수정 답글'), updatedAt);
    const updated = await repository.save(saved);
    expect(updated.content.value).toBe('수정 답글');
    expect(updated.parentId).toBe(2);
    expect(commentRecord.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: {
        content: '수정 답글',
        updatedAt,
      },
    });

    expect((await repository.findById(7))?.parentId).toBe(2);
    expect(await repository.findById(999)).toBeNull();
  });

  it('findRootPageByPostId는 parentId=null 최상위 댓글만 작성순 페이징 조회하고 findRepliesByParentIds는 IN 일괄 조회한다', async () => {
    const { prisma, commentRecord } = createMockPrisma();
    commentRecord.findMany
      .mockResolvedValueOnce([
        {
          id: 11,
          postId: 10,
          parentId: null,
          authorId: 2,
          content: '둘째 페이지 첫 댓글',
          createdAt: updatedAt,
          updatedAt,
        },
      ])
      .mockResolvedValueOnce([
        {
          id: 12,
          postId: 10,
          parentId: 11,
          authorId: 4,
          content: '답글',
          createdAt: updatedAt,
          updatedAt,
        },
      ]);
    commentRecord.count.mockResolvedValueOnce(11);

    const repository = new PrismaCommentRepository(prisma);
    const page = await repository.findRootPageByPostId(10, { page: 1, size: 10 });

    expect(commentRecord.findMany).toHaveBeenNthCalledWith(1, {
      where: { postId: 10, parentId: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: 10,
      take: 10,
    });
    expect(commentRecord.count).toHaveBeenCalledWith({ where: { postId: 10, parentId: null } });
    expect(page.totalElements).toBe(11);
    expect(page.items[0]?.id).toBe(11);
    expect(page.items[0]?.parentId).toBeNull();

    expect(await repository.findRepliesByParentIds([])).toEqual([]);
    expect(commentRecord.findMany).toHaveBeenCalledTimes(1);

    const replies = await repository.findRepliesByParentIds([11]);
    expect(commentRecord.findMany).toHaveBeenNthCalledWith(2, {
      where: { parentId: { in: [11] } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    expect(replies).toHaveLength(1);
    expect(replies[0]?.parentId).toBe(11);
  });

  it('deleteById, deleteAllByParentId, deleteAllByPostId를 deleteMany로 처리한다', async () => {
    const { prisma, commentRecord } = createMockPrisma();
    commentRecord.deleteMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 2 })
      .mockResolvedValueOnce({ count: 3 });

    const repository = new PrismaCommentRepository(prisma);
    expect(await repository.deleteById(7)).toBe(true);
    expect(await repository.deleteById(999)).toBe(false);
    expect(await repository.deleteAllByParentId(11)).toBe(2);
    expect(commentRecord.deleteMany).toHaveBeenNthCalledWith(3, { where: { parentId: 11 } });
    expect(await repository.deleteAllByPostId(10)).toBe(3);
    expect(commentRecord.deleteMany).toHaveBeenLastCalledWith({ where: { postId: 10 } });
  });
});
