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

  it('신규 저장(create), 갱신(update), 단건 조회(findById)를 도메인 Comment로 변환한다', async () => {
    const { prisma, commentRecord } = createMockPrisma();
    const createdRecord = {
      id: 7,
      postId: 10,
      authorId: 3,
      content: '프리즈마 댓글',
      createdAt,
      updatedAt: createdAt,
    };
    const updatedRecord = {
      ...createdRecord,
      content: '수정 댓글',
      updatedAt,
    };

    commentRecord.create.mockResolvedValueOnce(createdRecord);
    commentRecord.update.mockResolvedValueOnce(updatedRecord);
    commentRecord.findUnique.mockResolvedValueOnce(updatedRecord).mockResolvedValueOnce(null);

    const repository = new PrismaCommentRepository(prisma);
    const saved = await repository.save(
      Comment.create(10, 3, CommentContent.create('프리즈마 댓글'), createdAt),
    );
    expect(saved.id).toBe(7);
    expect(commentRecord.create).toHaveBeenCalledWith({
      data: {
        postId: 10,
        authorId: 3,
        content: '프리즈마 댓글',
        createdAt,
        updatedAt: createdAt,
      },
    });

    saved.update(CommentContent.create('수정 댓글'), updatedAt);
    const updated = await repository.save(saved);
    expect(updated.content.value).toBe('수정 댓글');
    expect(commentRecord.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: {
        content: '수정 댓글',
        updatedAt,
      },
    });

    expect((await repository.findById(7))?.content.value).toBe('수정 댓글');
    expect(await repository.findById(999)).toBeNull();
  });

  it('findPageByPostId는 작성순(asc) 정렬·skip/take와 해당 게시글 전체 건수(count)를 반환한다', async () => {
    const { prisma, commentRecord } = createMockPrisma();
    commentRecord.findMany.mockResolvedValueOnce([
      {
        id: 11,
        postId: 10,
        authorId: 2,
        content: '둘째 페이지 첫 댓글',
        createdAt: updatedAt,
        updatedAt,
      },
    ]);
    commentRecord.count.mockResolvedValueOnce(11);

    const repository = new PrismaCommentRepository(prisma);
    const page = await repository.findPageByPostId(10, { page: 2, size: 10 });

    expect(commentRecord.findMany).toHaveBeenCalledWith({
      where: { postId: 10 },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: 10,
      take: 10,
    });
    expect(commentRecord.count).toHaveBeenCalledWith({ where: { postId: 10 } });
    expect(page.totalElements).toBe(11);
    expect(page.items[0]?.id).toBe(11);
  });

  it('deleteById와 deleteAllByPostId를 deleteMany로 처리한다', async () => {
    const { prisma, commentRecord } = createMockPrisma();
    commentRecord.deleteMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 3 });

    const repository = new PrismaCommentRepository(prisma);
    expect(await repository.deleteById(7)).toBe(true);
    expect(await repository.deleteById(999)).toBe(false);
    expect(await repository.deleteAllByPostId(10)).toBe(3);
    expect(commentRecord.deleteMany).toHaveBeenLastCalledWith({ where: { postId: 10 } });
  });
});
