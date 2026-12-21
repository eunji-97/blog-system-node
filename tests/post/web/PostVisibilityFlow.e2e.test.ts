import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { AuthService } from '../../../src/auth/application/AuthService.js';
import { RefreshTokenRevocationEventListener } from '../../../src/auth/application/RefreshTokenRevocationEventListener.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { BcryptPasswordHasher } from '../../../src/auth/infrastructure/BcryptPasswordHasher.js';
import { CryptoRefreshTokenGenerator } from '../../../src/auth/infrastructure/CryptoRefreshTokenGenerator.js';
import { InMemoryRefreshTokenRepository } from '../../../src/auth/infrastructure/InMemoryRefreshTokenRepository.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { Sha256RefreshTokenHasher } from '../../../src/auth/infrastructure/Sha256RefreshTokenHasher.js';
import { CommentDeletionEventListener } from '../../../src/comment/application/CommentDeletionEventListener.js';
import { CommentService } from '../../../src/comment/application/CommentService.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { WITHDRAWN_MEMBER_NICKNAME } from '../../../src/member/domain/MemberStatus.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';
import { PostService } from '../../../src/post/application/PostService.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('게시글 공개 범위 및 내 게시글 목록 전체 무세션 E2E 흐름 (AC89–AC104)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-21T02:00:00.000Z');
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
    const revocationListener = new RefreshTokenRevocationEventListener(refreshTokenRepository);
    const memberService = new MemberService(
      memberRepository,
      passwordHasher,
      transactionManager,
      revocationListener,
      revocationListener,
      () => new Date(nowMs),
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

  it('가입·로그인 → 공개/비공개 작성 → 공개 vs 내 목록 필터 → 비공개 404 은닉 → 본인 열람·댓글 → 공개↔비공개 전환 → 선택적 인증 401 → 탈퇴 후 비공개 차단 전체 흐름을 무세션으로 검증한다', async () => {
    const app = buildFullApp();
    const passwordA = 'AuthorPass1!';
    const passwordB = 'ReaderPass2@';

    // 1. 회원 A·B 가입 및 로그인
    const regA = await request(app).post('/api/v1/members').send({
      email: 'author.vis@example.com',
      rawPassword: passwordA,
      nickname: '공개작성자1',
    });
    expect(regA.status).toBe(201);
    const regB = await request(app).post('/api/v1/members').send({
      email: 'other.vis@example.com',
      rawPassword: passwordB,
      nickname: '타인회원2',
    });
    expect(regB.status).toBe(201);

    const loginA = await request(app).post('/api/v1/auth/login').send({
      email: 'author.vis@example.com',
      rawPassword: passwordA,
    });
    expect(loginA.status).toBe(200);
    const tokenA = loginA.body.accessToken as string;

    const loginB = await request(app).post('/api/v1/auth/login').send({
      email: 'other.vis@example.com',
      rawPassword: passwordB,
    });
    expect(loginB.status).toBe(200);
    const tokenB = loginB.body.accessToken as string;

    // 2. 회원 A 공개(기본값 생략)·비공개 게시글 작성, 회원 B 공개 게시글 작성 (AC89, AC90)
    const postAPublicRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'A의 기본 공개 게시글', content: '공개 본문' });
    expect(postAPublicRes.status).toBe(201);
    expect(postAPublicRes.body.visibility).toBe('PUBLIC');
    const postAPublicId = postAPublicRes.body.id as number;

    nowMs = baseTimeMs + 1000;
    const postAPrivateRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'A의 비공개 게시글', content: '비밀 본문', visibility: 'PRIVATE' });
    expect(postAPrivateRes.status).toBe(201);
    expect(postAPrivateRes.body.visibility).toBe('PRIVATE');
    const postAPrivateId = postAPrivateRes.body.id as number;

    nowMs = baseTimeMs + 2000;
    const postBPublicRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ title: 'B의 공개 게시글', content: '타인 공개 본문' });
    expect(postBPublicRes.status).toBe(201);
    const postBPublicId = postBPublicRes.body.id as number;

    // 3. 공개 목록(PUBLIC 전용) vs 내 게시글 목록(ALL / PUBLIC / PRIVATE 필터) (AC93–AC95)
    const publicListRes = await request(app).get('/api/v1/posts');
    expect(publicListRes.status).toBe(200);
    expect(publicListRes.body.totalElements).toBe(2);
    expect((publicListRes.body.items as { id: number }[]).map((item) => item.id)).toEqual([
      postBPublicId,
      postAPublicId,
    ]);
    expect(publicListRes.headers['set-cookie']).toBeUndefined();

    const myAllRes = await request(app)
      .get('/api/v1/posts/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(myAllRes.status).toBe(200);
    expect(myAllRes.body.totalElements).toBe(2);
    expect(
      (myAllRes.body.items as { id: number; visibility: string }[]).map((item) => ({
        id: item.id,
        visibility: item.visibility,
      })),
    ).toEqual([
      { id: postAPrivateId, visibility: 'PRIVATE' },
      { id: postAPublicId, visibility: 'PUBLIC' },
    ]);
    expect('content' in ((myAllRes.body.items as Record<string, unknown>[])[0] ?? {})).toBe(false);
    expect(myAllRes.headers['set-cookie']).toBeUndefined();

    const myPrivateRes = await request(app)
      .get('/api/v1/posts/me?visibility=PRIVATE')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(myPrivateRes.status).toBe(200);
    expect(myPrivateRes.body.totalElements).toBe(1);
    expect((myPrivateRes.body.items as { id: number }[]).map((item) => item.id)).toEqual([
      postAPrivateId,
    ]);

    const myPublicRes = await request(app)
      .get('/api/v1/posts/me?visibility=PUBLIC')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(myPublicRes.status).toBe(200);
    expect(myPublicRes.body.totalElements).toBe(1);
    expect((myPublicRes.body.items as { id: number }[]).map((item) => item.id)).toEqual([
      postAPublicId,
    ]);

    // 4. 비회원·회원 B의 비공개 게시글 단건·댓글 조회·댓글 작성 404 은닉 (AC99, AC102)
    expect((await request(app).get(`/api/v1/posts/${String(postAPrivateId)}`)).status).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/posts/${String(postAPrivateId)}`)
          .set('Authorization', `Bearer ${tokenB}`)
      ).body.code,
    ).toBe(PostErrorCode.POST_NOT_FOUND);
    expect(
      (await request(app).get(`/api/v1/posts/${String(postAPrivateId)}/comments`)).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/posts/${String(postAPrivateId)}/comments`)
          .set('Authorization', `Bearer ${tokenB}`)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/posts/${String(postAPrivateId)}/comments`)
          .set('Authorization', `Bearer ${tokenB}`)
          .send({ content: '타인 침입 댓글' })
      ).status,
    ).toBe(404);

    // 5. 회원 A 본인의 비공개 게시글 단건 조회·댓글 작성·댓글 목록 조회 허용 (AC98, AC101)
    const ownerPrivateDetail = await request(app)
      .get(`/api/v1/posts/${String(postAPrivateId)}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerPrivateDetail.status).toBe(200);
    expect(ownerPrivateDetail.body.visibility).toBe('PRIVATE');

    const ownerPrivateComment = await request(app)
      .post(`/api/v1/posts/${String(postAPrivateId)}/comments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: '비공개 본인 메모' });
    expect(ownerPrivateComment.status).toBe(201);

    const ownerPrivateComments = await request(app)
      .get(`/api/v1/posts/${String(postAPrivateId)}/comments`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerPrivateComments.status).toBe(200);
    expect(ownerPrivateComments.body.totalElements).toBe(1);

    // 6. 수정 시 visibility 생략 유지 + 공개↔비공개 전환 반영 (AC92, AC93)
    nowMs = baseTimeMs + 10_000;
    const keepPrivatePatch = await request(app)
      .patch(`/api/v1/posts/${String(postAPrivateId)}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '여전히 비공개', content: '비밀 본문 수정' });
    expect(keepPrivatePatch.status).toBe(200);
    expect(keepPrivatePatch.body.visibility).toBe('PRIVATE');

    nowMs = baseTimeMs + 20_000;
    const turnPublicPatch = await request(app)
      .patch(`/api/v1/posts/${String(postAPrivateId)}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '이제 공개됨', content: '공개 본문', visibility: 'PUBLIC' });
    expect(turnPublicPatch.status).toBe(200);
    expect(turnPublicPatch.body.visibility).toBe('PUBLIC');

    // 비회원도 전환된 게시글과 댓글을 조회할 수 있으며 공개 목록 집계도 3건으로 증가
    expect((await request(app).get(`/api/v1/posts/${String(postAPrivateId)}`)).status).toBe(200);
    expect(
      (await request(app).get(`/api/v1/posts/${String(postAPrivateId)}/comments`)).body
        .totalElements,
    ).toBe(1);
    expect((await request(app).get('/api/v1/posts')).body.totalElements).toBe(3);

    // 다시 비공개로 전환하면 공개 목록에서 즉시 제외
    nowMs = baseTimeMs + 30_000;
    const turnBackPrivate = await request(app)
      .patch(`/api/v1/posts/${String(postAPrivateId)}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '다시 비공개', content: '다시 비밀', visibility: 'PRIVATE' });
    expect(turnBackPrivate.status).toBe(200);
    expect(turnBackPrivate.body.visibility).toBe('PRIVATE');
    expect((await request(app).get('/api/v1/posts')).body.totalElements).toBe(2);

    // 7. 선택적 인증에 무효 토큰 전달 시 401 거절 (AC103)
    const invalidHeaderDetail = await request(app)
      .get(`/api/v1/posts/${String(postAPublicId)}`)
      .set('Authorization', 'Bearer invalid.jwt');
    expect(invalidHeaderDetail.status).toBe(401);
    expect(invalidHeaderDetail.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

    const invalidHeaderComments = await request(app)
      .get(`/api/v1/posts/${String(postAPublicId)}/comments`)
      .set('Authorization', 'Basic invalid');
    expect(invalidHeaderComments.status).toBe(401);
    expect(invalidHeaderComments.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

    // 8. 회원 A 탈퇴 후 잔여 토큰으로 내 게시글 목록(404 MEMBER_NOT_FOUND) 및 비공개 게시글·댓글(404 POST_NOT_FOUND) 차단, 공개 게시글은 탈퇴한 회원으로 유지 (AC97, AC100, AC87)
    nowMs = baseTimeMs + 40_000;
    const withdrawRes = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ currentRawPassword: passwordA });
    expect(withdrawRes.status).toBe(204);

    const withdrawnMyPosts = await request(app)
      .get('/api/v1/posts/me')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(withdrawnMyPosts.status).toBe(404);
    expect(withdrawnMyPosts.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

    const withdrawnPrivateDetail = await request(app)
      .get(`/api/v1/posts/${String(postAPrivateId)}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(withdrawnPrivateDetail.status).toBe(404);
    expect(withdrawnPrivateDetail.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

    const withdrawnPrivateComments = await request(app)
      .get(`/api/v1/posts/${String(postAPrivateId)}/comments`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(withdrawnPrivateComments.status).toBe(404);
    expect(withdrawnPrivateComments.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

    const preservedPublicDetail = await request(app).get(`/api/v1/posts/${String(postAPublicId)}`);
    expect(preservedPublicDetail.status).toBe(200);
    expect(preservedPublicDetail.body.authorNickname).toBe(WITHDRAWN_MEMBER_NICKNAME);
    expect(preservedPublicDetail.body.visibility).toBe('PUBLIC');
    expect(preservedPublicDetail.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(preservedPublicDetail.body)).not.toContain('author.vis@example.com');
  });
});
