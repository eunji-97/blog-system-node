import 'dotenv/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { CommentDeletionEventListener } from '../../../src/comment/application/CommentDeletionEventListener.js';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { PrismaCommentRepository } from '../../../src/comment/infrastructure/PrismaCommentRepository.js';
import { createPrismaClient } from '../../../src/common/infrastructure/prisma.js';
import { PrismaTransactionManager } from '../../../src/common/infrastructure/PrismaTransactionManager.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { PrismaMemberRepository } from '../../../src/member/infrastructure/PrismaMemberRepository.js';
import { PostService } from '../../../src/post/application/PostService.js';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { PrismaPostRepository } from '../../../src/post/infrastructure/PrismaPostRepository.js';

const testDatabaseUrl = process.env['TEST_DATABASE_URL'] ?? process.env['DATABASE_URL'];
const prisma = createPrismaClient(testDatabaseUrl);
const memberRepository = new PrismaMemberRepository(prisma);
const postRepository = new PrismaPostRepository(prisma);
const commentRepository = new PrismaCommentRepository(prisma);

async function createMember(email: string, nickname: string): Promise<number> {
  const saved = await memberRepository.save(
    Member.register(
      Email.create(email),
      PasswordHash.create('$2b$10$commentdbtesthash'),
      Nickname.create(nickname),
    ),
  );
  if (saved.id === null) {
    throw new Error('saved member id must not be null');
  }
  return saved.id;
}

async function createPost(authorId: number, title: string, now: Date): Promise<number> {
  const saved = await postRepository.save(
    Post.create(authorId, PostTitle.create(title), PostContent.create('게시글 본문'), now),
  );
  if (saved.id === null) {
    throw new Error('saved post id must not be null');
  }
  return saved.id;
}

describe('PrismaCommentRepository (MySQL integration)', () => {
  beforeEach(async () => {
    await prisma.commentRecord.deleteMany();
    await prisma.postRecord.deleteMany();
    await prisma.memberRecord.deleteMany();
  });

  afterAll(async () => {
    await prisma.commentRecord.deleteMany();
    await prisma.postRecord.deleteMany();
    await prisma.memberRecord.deleteMany();
    await prisma.$disconnect();
  });

  it('댓글을 MySQL에 저장·단건 조회·갱신·하드 삭제한다 (R35, R38)', async () => {
    const createdAt = new Date('2026-12-18T01:00:00.000Z');
    const updatedAt = new Date('2026-12-18T02:00:00.000Z');
    const authorId = await createMember('commenter@example.com', '댓글작성자');
    const postId = await createPost(authorId, '댓글 대상 게시글', createdAt);

    const saved = await commentRepository.save(
      Comment.create(postId, authorId, CommentContent.create('첫 줄\n둘째 줄'), createdAt),
    );
    if (saved.id === null) {
      throw new Error('saved comment id must not be null');
    }

    const found = await commentRepository.findById(saved.id);
    expect(found?.postId).toBe(postId);
    expect(found?.authorId).toBe(authorId);
    expect(found?.content.value).toBe('첫 줄\n둘째 줄');

    saved.update(CommentContent.create('수정된 댓글'), updatedAt);
    const updated = await commentRepository.save(saved);
    expect(updated.content.value).toBe('수정된 댓글');
    expect(updated.updatedAt.toISOString()).toBe('2026-12-18T02:00:00.000Z');

    expect(await commentRepository.deleteById(saved.id)).toBe(true);
    expect(await commentRepository.deleteById(saved.id)).toBe(false);
    expect(await commentRepository.findById(saved.id)).toBeNull();
  });

  it('최상위 댓글과 답글을 MySQL에 저장·조회·갱신·하위 답글 연쇄 삭제한다 (R35, R38, R52, R55, R57)', async () => {
    const t1 = new Date('2026-12-18T01:00:00.000Z');
    const t2 = new Date('2026-12-18T02:00:00.000Z');
    const t3 = new Date('2026-12-18T03:00:00.000Z');
    const authorA = await createMember('a@example.com', '작성자에이');
    const authorB = await createMember('b@example.com', '작성자비');
    const post1Id = await createPost(authorA, '게시글1', t1);
    const post2Id = await createPost(authorA, '게시글2', t1);

    const root1 = await commentRepository.save(
      Comment.create(post1Id, authorA, CommentContent.create('첫째 댓글'), t1),
    );
    const root2 = await commentRepository.save(
      Comment.create(post1Id, authorB, CommentContent.create('둘째 댓글'), t1),
    );
    const root3 = await commentRepository.save(
      Comment.create(post1Id, authorA, CommentContent.create('셋째 댓글'), t2),
    );
    const reply1B = await commentRepository.save(
      Comment.create(post1Id, authorB, CommentContent.create('첫째-답글2'), t3, root1.id),
    );
    const reply1A = await commentRepository.save(
      Comment.create(post1Id, authorA, CommentContent.create('첫째-답글1'), t2, root1.id),
    );
    const reply2A = await commentRepository.save(
      Comment.create(post1Id, authorA, CommentContent.create('둘째-답글1'), t2, root2.id),
    );
    const otherPostComment = await commentRepository.save(
      Comment.create(post2Id, authorB, CommentContent.create('다른 글 댓글'), t1),
    );

    expect(root1.parentId).toBeNull();
    expect(reply1A.parentId).toBe(root1.id);

    // 답글 수정 시 parentId 불변 검증
    reply1A.update(CommentContent.create('첫째-답글1 수정'), t3);
    const updatedReply = await commentRepository.save(reply1A);
    expect(updatedReply.content.value).toBe('첫째-답글1 수정');
    expect(updatedReply.parentId).toBe(root1.id);

    // 최상위 댓글 전용 0-based 페이징·집계 (답글 제외)
    const page0 = await commentRepository.findRootPageByPostId(post1Id, { page: 0, size: 2 });
    expect(page0.totalElements).toBe(3);
    expect(page0.items.map((item) => item.id)).toEqual([root1.id, root2.id]);

    const page1 = await commentRepository.findRootPageByPostId(post1Id, { page: 1, size: 2 });
    expect(page1.totalElements).toBe(3);
    expect(page1.items.map((item) => item.id)).toEqual([root3.id]);

    // 부모 식별자 목록 기준 답글 일괄 조회 (createdAt ASC, id ASC)
    expect(await commentRepository.findRepliesByParentIds([])).toEqual([]);
    const replies = await commentRepository.findRepliesByParentIds([root1.id ?? 0, root2.id ?? 0]);
    expect(replies.map((item) => item.id)).toEqual([reply1A.id, reply2A.id, reply1B.id]);

    // 부모별 하위 답글 삭제 후 root1 삭제 (root2와 reply2A는 보존)
    expect(await commentRepository.deleteAllByParentId(root1.id ?? 0)).toBe(2);
    expect(await commentRepository.deleteById(root1.id ?? 0)).toBe(true);
    expect(await commentRepository.findRepliesByParentIds([root1.id ?? 0])).toEqual([]);
    expect(
      (await commentRepository.findRepliesByParentIds([root2.id ?? 0])).map((r) => r.id),
    ).toEqual([reply2A.id]);

    // 무-FK 환경에서 PostService.delete() 트랜잭션 + CommentDeletionEventListener로 최상위+답글 일괄 연쇄 삭제 검증
    const postService = new PostService(
      postRepository,
      memberRepository,
      () => t3,
      new PrismaTransactionManager(prisma),
      new CommentDeletionEventListener(commentRepository),
    );
    await postService.delete(authorA, post1Id);

    expect(await postRepository.findById(post1Id)).toBeNull();
    expect(
      (await commentRepository.findRootPageByPostId(post1Id, { page: 0, size: 10 })).totalElements,
    ).toBe(0);
    expect(await commentRepository.findRepliesByParentIds([root2.id ?? 0])).toEqual([]);
    expect(otherPostComment.id).not.toBeNull();
    if (otherPostComment.id !== null) {
      expect(await commentRepository.findById(otherPostComment.id)).not.toBeNull();
    }

    // deleteAllByPostId 직접 호출 검증 (다른 게시글 댓글 정리)
    expect(await commentRepository.deleteAllByPostId(post2Id)).toBe(1);
    expect(await commentRepository.deleteAllByPostId(post2Id)).toBe(0);
  });
});
