import 'dotenv/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrismaClient } from '../../../src/common/infrastructure/prisma.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { PrismaMemberRepository } from '../../../src/member/infrastructure/PrismaMemberRepository.js';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { PostVisibility } from '../../../src/post/domain/PostVisibility.js';
import { PrismaPostRepository } from '../../../src/post/infrastructure/PrismaPostRepository.js';

const testDatabaseUrl = process.env['TEST_DATABASE_URL'] ?? process.env['DATABASE_URL'];
const prisma = createPrismaClient(testDatabaseUrl);
const memberRepository = new PrismaMemberRepository(prisma);
const postRepository = new PrismaPostRepository(prisma);

async function createAuthor(email: string, nickname: string): Promise<number> {
  const saved = await memberRepository.save(
    Member.register(
      Email.create(email),
      PasswordHash.create('$2b$10$postdbtesthashvalue'),
      Nickname.create(nickname),
    ),
  );
  if (saved.id === null) {
    throw new Error('saved author id must not be null');
  }
  return saved.id;
}

describe('PrismaPostRepository (MySQL integration)', () => {
  beforeEach(async () => {
    await prisma.postRecord.deleteMany();
    await prisma.memberRecord.deleteMany();
  });

  afterAll(async () => {
    await prisma.postRecord.deleteMany();
    await prisma.memberRecord.deleteMany();
    await prisma.$disconnect();
  });

  it('게시글을 공개 범위와 함께 MySQL에 저장·단건 조회·갱신·하드 삭제한다 (R29, R32, R46, R47)', async () => {
    const authorId = await createAuthor('author@example.com', '작성자1');
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const updatedAt = new Date('2026-12-18T02:30:00.000Z');

    const saved = await postRepository.save(
      Post.create(
        authorId,
        PostTitle.create('  MySQL 게시글  '),
        PostContent.create('첫 줄\n둘째 줄'),
        createdAt,
      ),
    );
    expect(saved.id).not.toBeNull();
    if (saved.id === null) {
      throw new Error('saved post id must not be null');
    }

    const found = await postRepository.findById(saved.id);
    expect(found?.authorId).toBe(authorId);
    expect(found?.title.value).toBe('MySQL 게시글');
    expect(found?.content.value).toBe('첫 줄\n둘째 줄');
    expect(found?.visibility).toBe(PostVisibility.PUBLIC);
    expect(found?.createdAt.toISOString()).toBe('2026-12-18T01:00:00.000Z');
    expect(found?.updatedAt.toISOString()).toBe('2026-12-18T01:00:00.000Z');

    saved.update(
      PostTitle.create('수정된 제목'),
      PostContent.create('수정된 본문'),
      updatedAt,
      PostVisibility.PRIVATE,
    );
    const updated = await postRepository.save(saved);
    expect(updated.title.value).toBe('수정된 제목');
    expect(updated.content.value).toBe('수정된 본문');
    expect(updated.visibility).toBe(PostVisibility.PRIVATE);
    expect(updated.updatedAt.toISOString()).toBe('2026-12-18T02:30:00.000Z');

    expect(await postRepository.deleteById(saved.id)).toBe(true);
    expect(await postRepository.deleteById(saved.id)).toBe(false);
    expect(await postRepository.findById(saved.id)).toBeNull();
  });

  it('MySQL에서 PUBLIC 전용 공개 목록과 작성자별 전체·필터 목록을 최신순 페이징 조회한다 (R31, R48, R49)', async () => {
    const authorA = await createAuthor('authora@example.com', '작성자하나');
    const authorB = await createAuthor('authorb@example.com', '작성자둘');

    const t1 = new Date('2026-12-18T01:00:00.000Z');
    const t2 = new Date('2026-12-18T02:00:00.000Z');
    const t3 = new Date('2026-12-18T03:00:00.000Z');

    const p1 = await postRepository.save(
      Post.create(authorA, PostTitle.create('오래된 공개 게시글'), PostContent.create('본문1'), t1),
    );
    const p2Private = await postRepository.save(
      Post.create(
        authorA,
        PostTitle.create('A 비공개 게시글'),
        PostContent.create('비밀 본문'),
        t2,
        PostVisibility.PRIVATE,
      ),
    );
    const p3 = await postRepository.save(
      Post.create(
        authorA,
        PostTitle.create('동시각 먼저 공개 게시글'),
        PostContent.create('본문2'),
        t2,
      ),
    );
    const p4 = await postRepository.save(
      Post.create(
        authorB,
        PostTitle.create('동시각 나중 공개 게시글'),
        PostContent.create('본문3'),
        t2,
      ),
    );
    const p5Private = await postRepository.save(
      Post.create(
        authorB,
        PostTitle.create('B 비공개 게시글'),
        PostContent.create('타인 비밀'),
        t3,
        PostVisibility.PRIVATE,
      ),
    );

    const firstPublicPage = await postRepository.findPublicPage({ page: 1, size: 2 });
    expect(firstPublicPage.totalElements).toBe(3);
    expect(firstPublicPage.items.map((item) => item.id)).toEqual([p4.id, p3.id]);

    const secondPublicPage = await postRepository.findPublicPage({ page: 2, size: 2 });
    expect(secondPublicPage.totalElements).toBe(3);
    expect(secondPublicPage.items.map((item) => item.id)).toEqual([p1.id]);

    const beyondPublicPage = await postRepository.findPublicPage({ page: 3, size: 2 });
    expect(beyondPublicPage.totalElements).toBe(3);
    expect(beyondPublicPage.items).toEqual([]);

    const authorAAll = await postRepository.findPageByAuthorId(authorA, { page: 1, size: 2 });
    expect(authorAAll.totalElements).toBe(3);
    expect(authorAAll.items.map((item) => item.id)).toEqual([p3.id, p2Private.id]);

    const authorAPublic = await postRepository.findPageByAuthorId(authorA, {
      page: 1,
      size: 10,
      visibility: PostVisibility.PUBLIC,
    });
    expect(authorAPublic.totalElements).toBe(2);
    expect(authorAPublic.items.map((item) => item.id)).toEqual([p3.id, p1.id]);

    const authorAPrivate = await postRepository.findPageByAuthorId(authorA, {
      page: 1,
      size: 10,
      visibility: PostVisibility.PRIVATE,
    });
    expect(authorAPrivate.totalElements).toBe(1);
    expect(authorAPrivate.items.map((item) => item.id)).toEqual([p2Private.id]);

    const authorBPrivate = await postRepository.findPageByAuthorId(authorB, {
      page: 1,
      size: 10,
      visibility: PostVisibility.PRIVATE,
    });
    expect(authorBPrivate.totalElements).toBe(1);
    expect(authorBPrivate.items.map((item) => item.id)).toEqual([p5Private.id]);
  });
});
