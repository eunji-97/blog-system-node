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
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('회원 탈퇴 전체 무세션 E2E 흐름 (AC77–AC88)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-18T06:00:00.000Z');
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

  it('가입 → 다중 기기 로그인 → 게시글·댓글 작성 → 회원 탈퇴 → 기존 토큰 전면 차단 → 공개 조회 탈퇴한 회원 표시 → 동일 이메일·닉네임 재가입 전체 흐름을 검증한다', async () => {
    const app = buildFullApp();
    const passwordA = 'LeavingPass1!';
    const passwordB = 'StayingPass2@';

    // 1. 회원 A·B 가입 및 다중 기기 로그인
    const regA = await request(app).post('/api/v1/members').send({
      email: 'leaving.user@example.com',
      rawPassword: passwordA,
      nickname: '탈퇴할회원',
    });
    const regB = await request(app).post('/api/v1/members').send({
      email: 'staying.user@example.com',
      rawPassword: passwordB,
      nickname: '남아있는회원',
    });
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);
    const memberAId = regA.body.id as number;

    const loginA1 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'leaving.user@example.com', rawPassword: passwordA });
    const loginA2 = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'leaving.user@example.com', rawPassword: passwordA });
    const loginB = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'staying.user@example.com', rawPassword: passwordB });
    expect(loginA1.status).toBe(200);
    expect(loginA2.status).toBe(200);
    expect(loginB.status).toBe(200);

    const tokenA = loginA1.body.accessToken as string;
    const refreshA1 = loginA1.body.refreshToken as string;
    const refreshA2 = loginA2.body.refreshToken as string;
    const tokenB = loginB.body.accessToken as string;

    // 2. 회원 A 게시글 작성 + 회원 A·B 댓글 작성
    const postRes = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '탈퇴 전 게시글', content: '탈퇴 후에도 보존되는 본문입니다.' });
    expect(postRes.status).toBe(201);
    const postId = postRes.body.id as number;

    nowMs = baseTimeMs + 10_000;
    const commentARes = await request(app)
      .post(`/api/v1/posts/${String(postId)}/comments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ content: '탈퇴 전 회원 A 댓글' });
    expect(commentARes.status).toBe(201);
    const commentAId = commentARes.body.id as number;

    nowMs = baseTimeMs + 20_000;
    const commentBRes = await request(app)
      .post(`/api/v1/posts/${String(postId)}/comments`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ content: '유지 회원 B 댓글' });
    expect(commentBRes.status).toBe(201);

    // 3. 회원 A 탈퇴 (DELETE /api/v1/members/me -> 204)
    nowMs = baseTimeMs + 30_000;
    const withdrawRes = await request(app)
      .delete('/api/v1/members/me')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ currentRawPassword: passwordA });
    expect(withdrawRes.status).toBe(204);
    expect(withdrawRes.headers['set-cookie']).toBeUndefined();

    // 4. 탈퇴 직후 기존 액세스 토큰으로 회원·게시글·댓글 쓰기 전면 차단 (404 MEMBER_NOT_FOUND)
    const blockedRequests = [
      request(app).get('/api/v1/members/me').set('Authorization', `Bearer ${tokenA}`),
      request(app)
        .patch('/api/v1/members/me/nickname')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ nickname: '변경시도' }),
      request(app)
        .patch('/api/v1/members/me/password')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ currentRawPassword: passwordA, newRawPassword: 'NextPass2@' }),
      request(app)
        .delete('/api/v1/members/me')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ currentRawPassword: passwordA }),
      request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: '탈퇴후작성', content: '차단되어야 함' }),
      request(app)
        .patch(`/api/v1/posts/${String(postId)}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: '탈퇴후수정', content: '차단되어야 함' }),
      request(app)
        .delete(`/api/v1/posts/${String(postId)}`)
        .set('Authorization', `Bearer ${tokenA}`),
      request(app)
        .post(`/api/v1/posts/${String(postId)}/comments`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ content: '탈퇴후댓글' }),
      request(app)
        .patch(`/api/v1/comments/${String(commentAId)}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ content: '탈퇴후댓글수정' }),
      request(app)
        .delete(`/api/v1/comments/${String(commentAId)}`)
        .set('Authorization', `Bearer ${tokenA}`),
    ];
    for (const reqPromise of blockedRequests) {
      const res = await reqPromise;
      expect(res.status).toBe(404);
      expect(res.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);
      expect(res.headers['set-cookie']).toBeUndefined();
    }

    // 5. 다중 기기 리프레시 토큰 재발급 차단 (401) 및 기존 이메일 로그인 차단 (401)
    for (const refreshToken of [refreshA1, refreshA2]) {
      const refreshRes = await request(app).post('/api/v1/auth/refresh').send({ refreshToken });
      expect(refreshRes.status).toBe(401);
    }
    const oldLoginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'leaving.user@example.com', rawPassword: passwordA });
    expect(oldLoginRes.status).toBe(401);
    expect(oldLoginRes.body.code).toBe(AuthErrorCode.INVALID_CREDENTIALS);

    // 6. 비회원 공개 조회 시 게시글·댓글은 보존되고 탈퇴 회원 작성자만 "탈퇴한 회원"으로 표시
    const postDetailRes = await request(app).get(`/api/v1/posts/${String(postId)}`);
    expect(postDetailRes.status).toBe(200);
    expect(postDetailRes.body.authorNickname).toBe(WITHDRAWN_MEMBER_NICKNAME);
    expect(postDetailRes.headers['set-cookie']).toBeUndefined();

    const postListRes = await request(app).get('/api/v1/posts');
    expect(postListRes.status).toBe(200);
    expect(
      (postListRes.body.items as { authorNickname: string }[]).map((item) => item.authorNickname),
    ).toEqual([WITHDRAWN_MEMBER_NICKNAME]);

    const commentsRes = await request(app).get(`/api/v1/posts/${String(postId)}/comments`);
    expect(commentsRes.status).toBe(200);
    expect(
      (commentsRes.body.items as { authorNickname: string; content: string }[]).map((item) => ({
        authorNickname: item.authorNickname,
        content: item.content,
      })),
    ).toEqual([
      { authorNickname: WITHDRAWN_MEMBER_NICKNAME, content: '탈퇴 전 회원 A 댓글' },
      { authorNickname: '남아있는회원', content: '유지 회원 B 댓글' },
    ]);
    expect(JSON.stringify(commentsRes.body)).not.toContain('leaving.user@example.com');
    expect(JSON.stringify(commentsRes.body)).not.toContain('passwordHash');

    // 7. 동일 이메일·닉네임으로 신규 재가입 및 로그인 성공
    const rejoinRes = await request(app).post('/api/v1/members').send({
      email: 'leaving.user@example.com',
      rawPassword: 'RejoinedPass3#',
      nickname: '탈퇴할회원',
    });
    expect(rejoinRes.status).toBe(201);
    expect(rejoinRes.body.id).not.toBe(memberAId);

    const reloginRes = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'leaving.user@example.com', rawPassword: 'RejoinedPass3#' });
    expect(reloginRes.status).toBe(200);

    const newMeRes = await request(app)
      .get('/api/v1/members/me')
      .set('Authorization', `Bearer ${reloginRes.body.accessToken as string}`);
    expect(newMeRes.status).toBe(200);
    expect(newMeRes.body).toEqual({
      id: rejoinRes.body.id,
      email: 'leaving.user@example.com',
      nickname: '탈퇴할회원',
      profileImageUrl: null,
    });
  });
});
