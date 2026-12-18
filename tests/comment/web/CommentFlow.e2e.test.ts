import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { AuthService } from '../../../src/auth/application/AuthService.js';
import { RefreshTokenRevocationEventListener } from '../../../src/auth/application/RefreshTokenRevocationEventListener.js';
import { BcryptPasswordHasher } from '../../../src/auth/infrastructure/BcryptPasswordHasher.js';
import { CryptoRefreshTokenGenerator } from '../../../src/auth/infrastructure/CryptoRefreshTokenGenerator.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { Sha256RefreshTokenHasher } from '../../../src/auth/infrastructure/Sha256RefreshTokenHasher.js';
import { CommentDeletionEventListener } from '../../../src/comment/application/CommentDeletionEventListener.js';
import { CommentService } from '../../../src/comment/application/CommentService.js';
import { CommentErrorCode } from '../../../src/comment/domain/CommentErrorCode.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';
import { PostService } from '../../../src/post/application/PostService.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('회원·게시글·댓글 작성 → 공개 작성순 조회 → 닉네임 변경 반영 → 타인 403 차단 → 본인 수정·삭제 → 게시글 삭제 시 연쇄 삭제 전체 무세션 E2E (AC63–AC76)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-18T01:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let postRepository: InMemoryPostRepository;
  let commentRepository: InMemoryCommentRepository;
  let passwordHasher: BcryptPasswordHasher;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    postRepository = new InMemoryPostRepository();
    commentRepository = new InMemoryCommentRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
  });

  function buildFullApp() {
    const transactionManager = new NoopTransactionManager();
    const memberService = new MemberService(
      memberRepository,
      passwordHasher,
      transactionManager,
      new RefreshTokenRevocationEventListener(refreshTokenRepository),
    );
    const authService = new AuthService({
      memberRepository,
      passwordHasher,
      tokenProvider,
      refreshTokenRepository,
      refreshTokenGenerator: new CryptoRefreshTokenGenerator(),
      refreshTokenHasher: new Sha256RefreshTokenHasher(),
      refreshTokenExpirationSeconds: JwtConfig.DEFAULT_REFRESH_TOKEN_EXPIRATION_SECONDS,
      clock: () => new Date(nowMs),
    });
    const postService = new PostService(
      postRepository,
      memberRepository,
      () => new Date(nowMs),
      transactionManager,
      new CommentDeletionEventListener(commentRepository),
    );
    const commentService = new CommentService(
      commentRepository,
      postRepository,
      memberRepository,
      () => new Date(nowMs),
    );
    return createApp({ memberService, authService, postService, commentService, tokenProvider });
  }

  it('회원 A·B 가입·로그인 → 게시글 작성 → 댓글 작성·공개 조회 → 닉네임 수정 반영 → 타인(게시글 주인) 403 차단 → 본인 수정·삭제 → 게시글 삭제 연쇄 삭제 전체 흐름을 검증한다', async () => {
    const app = buildFullApp();
    const rawPasswordA = 'AuthorPass1!';
    const rawPasswordB = 'CommenterPass2@';

    // 1. 회원 A·B 가입 및 로그인
    const regA = await request(app).post('/api/v1/members').send({
      email: 'post.owner@example.com',
      rawPassword: rawPasswordA,
      nickname: '게시글주인',
    });
    const regB = await request(app).post('/api/v1/members').send({
      email: 'comment.owner@example.com',
      rawPassword: rawPasswordB,
      nickname: '댓글작성자',
    });
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);

    const loginA = await request(app).post('/api/v1/auth/login').send({
      email: 'post.owner@example.com',
      rawPassword: rawPasswordA,
    });
    const loginB = await request(app).post('/api/v1/auth/login').send({
      email: 'comment.owner@example.com',
      rawPassword: rawPasswordB,
    });
    const tokenA = loginA.body.accessToken as string;
    const tokenB = loginB.body.accessToken as string;

    // 2. 회원 A 게시글 작성
    const postRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '댓글 테스트 게시글', content: '본문입니다.' });
    expect(postRes.status).toBe(201);
    const postId = postRes.body.id as number;

    // 3. 회원 A·B 순차 댓글 작성 (AC63, AC76)
    const commentARes = await request(app)
      .post(`/api/v1/posts/${String(postId)}/comments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: '작성자의 첫 댓글' });
    expect(commentARes.status).toBe(201);
    expect(commentARes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(commentARes.body)).not.toContain('post.owner@example.com');

    nowMs = baseTimeMs + 10_000;
    const commentBRes = await request(app)
      .post(`/api/v1/posts/${String(postId)}/comments`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ content: '회원 B의 두 번째 댓글\n줄바꿈 포함' });
    expect(commentBRes.status).toBe(201);
    expect(commentBRes.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(commentBRes.body)).not.toContain('comment.owner@example.com');

    const commentAId = commentARes.body.id as number;
    const commentBId = commentBRes.body.id as number;

    // 4. 비회원 작성순(ASC) 댓글 목록 공개 조회 (AC67, AC76)
    const guestListRes = await request(app).get(`/api/v1/posts/${String(postId)}/comments`);
    expect(guestListRes.status).toBe(200);
    expect(guestListRes.body.totalElements).toBe(2);
    expect(guestListRes.body.totalPages).toBe(1);
    const guestItems = guestListRes.body.items as { id: number; authorNickname: string }[];
    expect(guestItems.map((item) => item.id)).toEqual([commentAId, commentBId]);
    expect(guestItems.map((item) => item.authorNickname)).toEqual(['게시글주인', '댓글작성자']);
    expect(guestListRes.headers['set-cookie']).toBeUndefined();

    // 5. 회원 B 닉네임 수정 후 비회원 댓글 목록 조회 시 최신 닉네임 반영 확인
    const renameBRes = await request(app)
      .patch('/api/v1/members/me/nickname')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ nickname: '새댓글닉네임' });
    expect(renameBRes.status).toBe(200);

    const listAfterRenameRes = await request(app).get(`/api/v1/posts/${String(postId)}/comments`);
    const renamedItems = listAfterRenameRes.body.items as { id: number; authorNickname: string }[];
    expect(renamedItems.map((item) => item.authorNickname)).toEqual(['게시글주인', '새댓글닉네임']);

    // 6. 회원 A(게시글 작성자)가 회원 B 댓글 수정·삭제 시도 → 403 COMMENT_FORBIDDEN (AC72, AC75)
    const forbiddenPatchRes = await request(app)
      .patch(`/api/v1/comments/${String(commentBId)}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: '게시글 주인이 타인 댓글 수정 시도' });
    expect(forbiddenPatchRes.status).toBe(403);
    expect(forbiddenPatchRes.body.code).toBe(CommentErrorCode.COMMENT_FORBIDDEN);
    expect(forbiddenPatchRes.headers['set-cookie']).toBeUndefined();

    const forbiddenDeleteRes = await request(app)
      .delete(`/api/v1/comments/${String(commentBId)}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(forbiddenDeleteRes.status).toBe(403);
    expect(forbiddenDeleteRes.body.code).toBe(CommentErrorCode.COMMENT_FORBIDDEN);
    expect(forbiddenDeleteRes.headers['set-cookie']).toBeUndefined();

    // 7. 회원 B 본인 댓글 수정 (200 OK 및 updatedAt 갱신, AC71) 및 삭제 (204 No Content, AC74)
    nowMs = baseTimeMs + 60_000;
    const ownerPatchRes = await request(app)
      .patch(`/api/v1/comments/${String(commentBId)}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ content: '수정 완료 댓글' });
    expect(ownerPatchRes.status).toBe(200);
    expect(ownerPatchRes.body).toEqual({
      id: commentBId,
      postId,
      authorId: regB.body.id,
      authorNickname: '새댓글닉네임',
      content: '수정 완료 댓글',
      createdAt: '2026-12-18T01:00:10.000Z',
      updatedAt: '2026-12-18T01:01:00.000Z',
    });
    expect(ownerPatchRes.headers['set-cookie']).toBeUndefined();

    const ownerDeleteRes = await request(app)
      .delete(`/api/v1/comments/${String(commentBId)}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(ownerDeleteRes.status).toBe(204);
    expect(ownerDeleteRes.text).toBe('');
    expect(ownerDeleteRes.headers['set-cookie']).toBeUndefined();

    const listAfterDeleteRes = await request(app).get(`/api/v1/posts/${String(postId)}/comments`);
    expect(listAfterDeleteRes.status).toBe(200);
    expect(listAfterDeleteRes.body.totalElements).toBe(1);

    // 8. 회원 A 게시글 삭제 (204) → 잔여 댓글(commentA) 연쇄 삭제 및 댓글 목록 조회 404 POST_NOT_FOUND (AC69, AC76)
    const deletePostRes = await request(app)
      .delete(`/api/v1/posts/${String(postId)}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(deletePostRes.status).toBe(204);
    expect(deletePostRes.headers['set-cookie']).toBeUndefined();

    expect(await commentRepository.findById(commentAId)).toBeNull();

    const commentsOfDeletedPostRes = await request(app).get(
      `/api/v1/posts/${String(postId)}/comments`,
    );
    expect(commentsOfDeletedPostRes.status).toBe(404);
    expect(commentsOfDeletedPostRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);
  });
});
