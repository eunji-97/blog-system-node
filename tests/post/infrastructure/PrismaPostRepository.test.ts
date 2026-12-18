import { type PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { PrismaPostRepository } from '../../../src/post/infrastructure/PrismaPostRepository.js';

function createMockPrisma() {
  const postRecord = {
    create: vi.fn(),
    update: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    deleteMany: vi.fn(),
  };
  return {
    prisma: { postRecord } as unknown as PrismaClient,
    postRecord,
  };
}

describe('PrismaPostRepository (unit)', () => {
  const createdAt = new Date('2026-12-18T01:00:00.000Z');
  const updatedAt = new Date('2026-12-18T02:00:00.000Z');

  it('신규 저장(create), 갱신(update), 단건 조회(findById)를 도메인 Post로 변환한다', async () => {
    const { prisma, postRecord } = createMockPrisma();
    const createdRecord = {
      id: 10,
      authorId: 3,
      title: '프리즈마 제목',
      content: '프리즈마 본문',
      createdAt,
      updatedAt: createdAt,
    };
    const updatedRecord = {
      ...createdRecord,
      title: '수정된 제목',
      content: '수정된 본문',
      updatedAt,
    };

    postRecord.create.mockResolvedValueOnce(createdRecord);
    postRecord.update.mockResolvedValueOnce(updatedRecord);
    postRecord.findUnique.mockResolvedValueOnce(updatedRecord).mockResolvedValueOnce(null);

    const repository = new PrismaPostRepository(prisma);
    const saved = await repository.save(
      Post.create(
        3,
        PostTitle.create('프리즈마 제목'),
        PostContent.create('프리즈마 본문'),
        createdAt,
      ),
    );
    expect(saved.id).toBe(10);
    expect(postRecord.create).toHaveBeenCalledWith({
      data: {
        authorId: 3,
        title: '프리즈마 제목',
        content: '프리즈마 본문',
        createdAt,
        updatedAt: createdAt,
      },
    });

    saved.update(PostTitle.create('수정된 제목'), PostContent.create('수정된 본문'), updatedAt);
    const updated = await repository.save(saved);
    expect(updated.title.value).toBe('수정된 제목');
    expect(postRecord.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: {
        title: '수정된 제목',
        content: '수정된 본문',
        updatedAt,
      },
    });

    expect((await repository.findById(10))?.title.value).toBe('수정된 제목');
    expect(await repository.findById(999)).toBeNull();
  });

  it('findPage는 최신순 정렬·skip/take와 전체 건수(count)를 반환한다', async () => {
    const { prisma, postRecord } = createMockPrisma();
    postRecord.findMany.mockResolvedValueOnce([
      {
        id: 20,
        authorId: 2,
        title: '둘째 페이지 첫 글',
        content: '본문',
        createdAt: updatedAt,
        updatedAt,
      },
    ]);
    postRecord.count.mockResolvedValueOnce(11);

    const repository = new PrismaPostRepository(prisma);
    const page = await repository.findPage({ page: 2, size: 10 });

    expect(postRecord.findMany).toHaveBeenCalledWith({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 10,
      take: 10,
    });
    expect(page.totalElements).toBe(11);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.id).toBe(20);
  });

  it('deleteById는 삭제된 행이 있으면 true, 없으면 false를 반환한다', async () => {
    const { prisma, postRecord } = createMockPrisma();
    postRecord.deleteMany.mockResolvedValueOnce({ count: 1 }).mockResolvedValueOnce({ count: 0 });

    const repository = new PrismaPostRepository(prisma);
    expect(await repository.deleteById(10)).toBe(true);
    expect(await repository.deleteById(999)).toBe(false);
    expect(postRecord.deleteMany).toHaveBeenCalledWith({ where: { id: 10 } });
  });
});
