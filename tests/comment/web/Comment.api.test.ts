import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { CommentDeletionEventListener } from '../../../src/comment/application/CommentDeletionEventListener.js';
import { CommentService } from '../../../src/comment/application/CommentService.js';
import { CommentErrorCode } from '../../../src/comment/domain/CommentErrorCode.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { CommonErrorCode } from '../../../src/common/exception/CommonErrorCode.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';
import { PostService } from '../../../src/post/application/PostService.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('댓글 CRUD 및 연쇄 삭제 API (AC63–AC76)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-18T01:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let postRepository: InMemoryPostRepository;
  let commentRepository: InMemoryCommentRepository;
  let postService: PostService;
  let commentService: CommentService;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    postRepository = new InMemoryPostRepository();
    commentRepository = new InMemoryCommentRepository();
    postService = new PostService(
      postRepository,
      memberRepository,
      () => new Date(nowMs),
      new NoopTransactionManager(),
      new CommentDeletionEventListener(commentRepository),
    );
    commentService = new CommentService(
      commentRepository,
      postRepository,
      memberRepository,
      () => new Date(nowMs),
    );
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
  });

  function buildApp() {
    return createApp({ postService, commentService, tokenProvider });
  }

  async function createMember(email: string, nickname: string): Promise<number> {
    const saved = await memberRepository.save(
      Member.register(
        Email.create(email),
        PasswordHash.create('$2b$10$commentsecretpasswordhash'),
        Nickname.create(nickname),
      ),
    );
    if (saved.id === null) {
      throw new Error('saved member id must not be null');
    }
    return saved.id;
  }

  describe('POST /api/v1/posts/:postId/comments (댓글 작성)', () => {
    it('유효한 토큰과 본문으로 작성하면 201 Created를 반환하고 민감 정보·세션 쿠키를 노출하지 않는다 (AC63, AC76)', async () => {
      const app = buildApp();
      const authorId = await createMember('writer@example.com', '댓글작성자');
      const post = await postService.create(authorId, '게시글', '본문');
      const token = tokenProvider.createAccessToken(authorId);

      const res = await request(app)
        .post(`/api/v1/posts/${String(post.id)}/comments`)
        .set('Authorization', `Bearer ${token}`)
        .send({ content: '첫 줄\n둘째 줄' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: 1,
        postId: post.id,
        authorId,
        authorNickname: '댓글작성자',
        content: '첫 줄\n둘째 줄',
        createdAt: '2026-12-18T01:00:00.000Z',
        updatedAt: '2026-12-18T01:00:00.000Z',
      });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('writer@example.com');
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    });

    it.each([
      { label: '빈 문자열', body: { content: '' } },
      { label: '공백만 포함', body: { content: '   \n\t ' } },
      { label: '1,001자 초과', body: { content: '댓'.repeat(1_001) } },
      { label: '필드 누락', body: {} },
    ])('유효하지 않은 댓글 본문을 400 Bad Request로 거절한다 ($label, AC64)', async ({ body }) => {
      const app = buildApp();
      const authorId = await createMember('valid@example.com', '유효회원');
      const post = await postService.create(authorId, '게시글', '본문');
      const token = tokenProvider.createAccessToken(authorId);

      const res = await request(app)
        .post(`/api/v1/posts/${String(post.id)}/comments`)
        .set('Authorization', `Bearer ${token}`)
        .send(body);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe(CommonErrorCode.INVALID_INPUT);
      expect(res.headers['set-cookie']).toBeUndefined();
    });

    it('미인증·무효·만료 토큰은 401, 잘못된 postId는 400, 미존재 게시글·회원은 404로 거절한다 (AC64–AC66)', async () => {
      const app = buildApp();
      const authorId = await createMember('auth@example.com', '인증회원');
      const post = await postService.create(authorId, '게시글', '본문');
      const validToken = tokenProvider.createAccessToken(authorId);
      const missingMemberToken = tokenProvider.createAccessToken(999);

      const noAuthRes = await request(app)
        .post(`/api/v1/posts/${String(post.id)}/comments`)
        .send({ content: '댓글' });
      expect(noAuthRes.status).toBe(401);
      expect(noAuthRes.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);

      const invalidTokenRes = await request(app)
        .post(`/api/v1/posts/${String(post.id)}/comments`)
        .set('Authorization', 'Bearer bad.jwt.token')
        .send({ content: '댓글' });
      expect(invalidTokenRes.status).toBe(401);

      const badPostIdRes = await request(app)
        .post('/api/v1/posts/abc/comments')
        .set('Authorization', `Bearer ${validToken}`)
        .send({ content: '댓글' });
      expect(badPostIdRes.status).toBe(400);

      const missingPostRes = await request(app)
        .post('/api/v1/posts/999/comments')
        .set('Authorization', `Bearer ${validToken}`)
        .send({ content: '댓글' });
      expect(missingPostRes.status).toBe(404);
      expect(missingPostRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const missingMemberRes = await request(app)
        .post(`/api/v1/posts/${String(post.id)}/comments`)
        .set('Authorization', `Bearer ${missingMemberToken}`)
        .send({ content: '댓글' });
      expect(missingMemberRes.status).toBe(404);
      expect(missingMemberRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

      nowMs = baseTimeMs + 1800 * 1000;
      const expiredRes = await request(app)
        .post(`/api/v1/posts/${String(post.id)}/comments`)
        .set('Authorization', `Bearer ${validToken}`)
        .send({ content: '댓글' });
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    });
  });

  describe('GET /api/v1/posts/:postId/comments (공개 댓글 목록 조회)', () => {
    it('비회원도 작성순(ASC) 기본·지정 페이징 댓글 목록을 조회할 수 있다 (AC67, AC68, AC76)', async () => {
      const app = buildApp();
      const authorA = await createMember('a@example.com', '회원하나');
      const authorB = await createMember('b@example.com', '회원둘');
      const post1 = await postService.create(authorA, '게시글1', '본문1');
      const post2 = await postService.create(authorA, '게시글2', '본문2');

      await commentService.create(authorA, post1.id, '첫 댓글');
      nowMs = baseTimeMs + 1000;
      await commentService.create(authorB, post1.id, '둘째 댓글');
      nowMs = baseTimeMs + 2000;
      await commentService.create(authorA, post1.id, '셋째 댓글');
      await commentService.create(authorB, post2.id, '다른 글 댓글');

      const defaultRes = await request(app).get(`/api/v1/posts/${String(post1.id)}/comments`);
      expect(defaultRes.status).toBe(200);
      expect(defaultRes.body.page).toBe(0);
      expect(defaultRes.body.size).toBe(20);
      expect(defaultRes.body.totalElements).toBe(3);
      expect(defaultRes.body.totalPages).toBe(1);
      expect(defaultRes.body.hasNext).toBe(false);
      const defaultItems = defaultRes.body.items as { id: number; content: string }[];
      expect(defaultItems.map((item) => item.id)).toEqual([1, 2, 3]);
      expect(defaultItems[0]?.content).toBe('첫 댓글');
      expect(defaultRes.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(defaultRes.body)).not.toContain('a@example.com');
      expect(JSON.stringify(defaultRes.body)).not.toContain('passwordHash');

      const page0Res = await request(app).get(
        `/api/v1/posts/${String(post1.id)}/comments?page=0&size=2`,
      );
      expect(page0Res.status).toBe(200);
      const page0Items = page0Res.body.items as { id: number }[];
      expect(page0Items.map((item) => item.id)).toEqual([1, 2]);
      expect(page0Res.body.totalPages).toBe(2);
      expect(page0Res.body.hasNext).toBe(true);

      const emptyPageRes = await request(app).get(
        `/api/v1/posts/${String(post1.id)}/comments?page=2&size=2`,
      );
      expect(emptyPageRes.status).toBe(200);
      expect(emptyPageRes.body.items).toEqual([]);
      expect(emptyPageRes.body.hasNext).toBe(false);
    });

    it('미존재 게시글은 404 POST_NOT_FOUND, 잘못된 postId·페이징 쿼리는 400으로 거절한다 (AC69, AC70)', async () => {
      const app = buildApp();
      const authorId = await createMember('q@example.com', '쿼리회원');
      const post = await postService.create(authorId, '게시글', '본문');

      const missingPostRes = await request(app).get('/api/v1/posts/999/comments');
      expect(missingPostRes.status).toBe(404);
      expect(missingPostRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const badPostIdRes = await request(app).get('/api/v1/posts/0/comments');
      expect(badPostIdRes.status).toBe(400);

      for (const query of [
        '?page=-1',
        '?page=01',
        '?page=abc',
        '?size=0',
        '?size=101',
        '?page=0&page=1',
      ]) {
        const res = await request(app).get(`/api/v1/posts/${String(post.id)}/comments${query}`);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(CommonErrorCode.INVALID_INPUT);
      }
    });
  });

  describe('PATCH /api/v1/comments/:commentId (댓글 수정)', () => {
    it('댓글 작성자 본인이 수정하면 200 OK와 갱신된 본문·updatedAt을 반환한다 (AC71, AC76)', async () => {
      const app = buildApp();
      const authorId = await createMember('editor@example.com', '수정회원');
      const post = await postService.create(authorId, '게시글', '본문');
      const comment = await commentService.create(authorId, post.id, '원래 댓글');
      const token = tokenProvider.createAccessToken(authorId);

      nowMs = baseTimeMs + 30_000;
      const res = await request(app)
        .patch(`/api/v1/comments/${String(comment.id)}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ content: '수정된 댓글' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: comment.id,
        postId: post.id,
        authorId,
        authorNickname: '수정회원',
        content: '수정된 댓글',
        createdAt: '2026-12-18T01:00:00.000Z',
        updatedAt: '2026-12-18T01:00:30.000Z',
      });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('editor@example.com');
    });

    it('타인(게시글 작성자 포함)은 403, 미인증은 401, 미존재는 404, 잘못된 입력·ID는 400으로 거절한다 (AC72, AC73)', async () => {
      const app = buildApp();
      const postOwnerId = await createMember('postowner@example.com', '글주인');
      const commenterId = await createMember('commenter@example.com', '댓주인');
      const post = await postService.create(postOwnerId, '게시글', '본문');
      const comment = await commentService.create(commenterId, post.id, '원래 댓글');
      const postOwnerToken = tokenProvider.createAccessToken(postOwnerId);
      const commenterToken = tokenProvider.createAccessToken(commenterId);

      const forbiddenRes = await request(app)
        .patch(`/api/v1/comments/${String(comment.id)}`)
        .set('Authorization', `Bearer ${postOwnerToken}`)
        .send({ content: '게시글 주인 수정 시도' });
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.code).toBe(CommentErrorCode.COMMENT_FORBIDDEN);

      const noAuthRes = await request(app)
        .patch(`/api/v1/comments/${String(comment.id)}`)
        .send({ content: '수정' });
      expect(noAuthRes.status).toBe(401);

      const notFoundRes = await request(app)
        .patch('/api/v1/comments/999')
        .set('Authorization', `Bearer ${commenterToken}`)
        .send({ content: '수정' });
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(CommentErrorCode.COMMENT_NOT_FOUND);

      const badIdRes = await request(app)
        .patch('/api/v1/comments/abc')
        .set('Authorization', `Bearer ${commenterToken}`)
        .send({ content: '수정' });
      expect(badIdRes.status).toBe(400);

      const badBodyRes = await request(app)
        .patch(`/api/v1/comments/${String(comment.id)}`)
        .set('Authorization', `Bearer ${commenterToken}`)
        .send({ content: '   ' });
      expect(badBodyRes.status).toBe(400);
    });
  });

  describe('DELETE /api/v1/comments/:commentId (댓글 하드 삭제)', () => {
    it('댓글 작성자 본인이 삭제하면 204 No Content를 반환하고 목록에서 제외된다 (AC74, AC76)', async () => {
      const app = buildApp();
      const authorId = await createMember('deleter@example.com', '삭제회원');
      const post = await postService.create(authorId, '게시글', '본문');
      const comment = await commentService.create(authorId, post.id, '삭제할 댓글');
      const token = tokenProvider.createAccessToken(authorId);

      const deleteRes = await request(app)
        .delete(`/api/v1/comments/${String(comment.id)}`)
        .set('Authorization', `Bearer ${token}`);
      expect(deleteRes.status).toBe(204);
      expect(deleteRes.text).toBe('');
      expect(deleteRes.headers['set-cookie']).toBeUndefined();

      const listRes = await request(app).get(`/api/v1/posts/${String(post.id)}/comments`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.totalElements).toBe(0);
      expect(listRes.body.items).toEqual([]);
    });

    it('타인(게시글 작성자 포함)은 403, 미인증은 401, 미존재는 404, 잘못된 ID는 400으로 거절한다 (AC75)', async () => {
      const app = buildApp();
      const postOwnerId = await createMember('po@example.com', '글주인1');
      const commenterId = await createMember('co@example.com', '댓주인2');
      const post = await postService.create(postOwnerId, '게시글', '본문');
      const comment = await commentService.create(commenterId, post.id, '보호 댓글');
      const postOwnerToken = tokenProvider.createAccessToken(postOwnerId);
      const commenterToken = tokenProvider.createAccessToken(commenterId);

      const forbiddenRes = await request(app)
        .delete(`/api/v1/comments/${String(comment.id)}`)
        .set('Authorization', `Bearer ${postOwnerToken}`);
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.code).toBe(CommentErrorCode.COMMENT_FORBIDDEN);

      const noAuthRes = await request(app).delete(`/api/v1/comments/${String(comment.id)}`);
      expect(noAuthRes.status).toBe(401);

      const notFoundRes = await request(app)
        .delete('/api/v1/comments/999')
        .set('Authorization', `Bearer ${commenterToken}`);
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(CommentErrorCode.COMMENT_NOT_FOUND);

      const badIdRes = await request(app)
        .delete('/api/v1/comments/0')
        .set('Authorization', `Bearer ${commenterToken}`);
      expect(badIdRes.status).toBe(400);
    });
  });
});
