import { type PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { PostVisibility } from '../../../src/post/domain/PostVisibility.js';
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

  it('신규 저장(create), 갱신(update), 단건 조회(findById)를 visibility 포함 도메인 Post로 변환한다', async () => {
    const { prisma, postRecord } = createMockPrisma();
    const createdRecord = {
      id: 10,
      authorId: 3,
      title: '프리즈마 제목',
      content: '프리즈마 본문',
      visibility: 'PRIVATE',
      createdAt,
      updatedAt: createdAt,
    };
    const updatedRecord = {
      ...createdRecord,
      title: '수정된 제목',
      content: '수정된 본문',
      visibility: 'PUBLIC',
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
        PostVisibility.PRIVATE,
      ),
    );
    expect(saved.id).toBe(10);
    expect(saved.visibility).toBe(PostVisibility.PRIVATE);
    expect(postRecord.create).toHaveBeenCalledWith({
      data: {
        authorId: 3,
        title: '프리즈마 제목',
        content: '프리즈마 본문',
        visibility: 'PRIVATE',
        createdAt,
        updatedAt: createdAt,
      },
    });

    saved.update(
      PostTitle.create('수정된 제목'),
      PostContent.create('수정된 본문'),
      updatedAt,
      PostVisibility.PUBLIC,
    );
    const updated = await repository.save(saved);
    expect(updated.title.value).toBe('수정된 제목');
    expect(updated.visibility).toBe(PostVisibility.PUBLIC);
    expect(postRecord.update).toHaveBeenCalledWith({
      where: { id: 10 },
      data: {
        title: '수정된 제목',
        content: '수정된 본문',
        visibility: 'PUBLIC',
        updatedAt,
      },
    });

    const found = await repository.findById(10);
    expect(found?.title.value).toBe('수정된 제목');
    expect(found?.visibility).toBe(PostVisibility.PUBLIC);
    expect(await repository.findById(999)).toBeNull();
  });

  it('findPublicPage는 PUBLIC 조건으로 최신순 정렬·skip/take와 전체 건수(count)를 반환한다 (R48)', async () => {
    const { prisma, postRecord } = createMockPrisma();
    postRecord.findMany.mockResolvedValueOnce([
      {
        id: 20,
        authorId: 2,
        title: '둘째 페이지 첫 게시글',
        content: '본문',
        visibility: 'PUBLIC',
        createdAt: updatedAt,
        updatedAt,
      },
    ]);
    postRecord.count.mockResolvedValueOnce(11);

    const repository = new PrismaPostRepository(prisma);
    const page = await repository.findPublicPage({ page: 2, size: 10 });

    expect(postRecord.findMany).toHaveBeenCalledWith({
      where: { visibility: 'PUBLIC' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 10,
      take: 10,
    });
    expect(postRecord.count).toHaveBeenCalledWith({ where: { visibility: 'PUBLIC' } });
    expect(page.totalElements).toBe(11);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]?.id).toBe(20);
    expect(page.items[0]?.visibility).toBe(PostVisibility.PUBLIC);
  });

  it('findPageByAuthorId는 작성자 조건 및 선택적 visibility 필터로 페이징 조회한다 (R49)', async () => {
    const { prisma, postRecord } = createMockPrisma();
    postRecord.findMany.mockResolvedValueOnce([
      {
        id: 30,
        authorId: 5,
        title: '내 비공개 게시글',
        content: '본문',
        visibility: 'PRIVATE',
        createdAt: updatedAt,
        updatedAt,
      },
    ]);
    postRecord.count.mockResolvedValueOnce(1);

    const repository = new PrismaPostRepository(prisma);
    const allMine = await repository.findPageByAuthorId(5, { page: 1, size: 10 });
    expect(postRecord.findMany).toHaveBeenCalledWith({
      where: { authorId: 5 },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 0,
      take: 10,
    });
    expect(postRecord.count).toHaveBeenCalledWith({ where: { authorId: 5 } });
    expect(allMine.totalElements).toBe(1);
    expect(allMine.items[0]?.visibility).toBe(PostVisibility.PRIVATE);

    postRecord.findMany.mockResolvedValueOnce([]);
    postRecord.count.mockResolvedValueOnce(0);
    const privateMine = await repository.findPageByAuthorId(5, {
      page: 1,
      size: 5,
      visibility: PostVisibility.PRIVATE,
    });
    expect(postRecord.findMany).toHaveBeenLastCalledWith({
      where: { authorId: 5, visibility: 'PRIVATE' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: 0,
      take: 5,
    });
    expect(postRecord.count).toHaveBeenLastCalledWith({
      where: { authorId: 5, visibility: 'PRIVATE' },
    });
    expect(privateMine.totalElements).toBe(0);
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
