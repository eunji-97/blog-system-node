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
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { MemberService } from '../../../src/member/application/MemberService.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';
import { PostService } from '../../../src/post/application/PostService.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('회원 가입·로그인 → 게시글 작성 → 공개 조회 → 닉네임 수정 반영 → 타인 403 차단 → 본인 수정·하드 삭제 전체 무세션 E2E (AC47–AC62)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-18T01:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let refreshTokenRepository: InMemoryRefreshTokenRepository;
  let postRepository: InMemoryPostRepository;
  let passwordHasher: BcryptPasswordHasher;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    refreshTokenRepository = new InMemoryRefreshTokenRepository();
    postRepository = new InMemoryPostRepository();
    passwordHasher = new BcryptPasswordHasher(4);
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
  });

  function buildFullApp() {
    const memberService = new MemberService(
      memberRepository,
      passwordHasher,
      new NoopTransactionManager(),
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
    const postService = new PostService(postRepository, memberRepository, () => new Date(nowMs));
    return createApp({ memberService, authService, postService, tokenProvider });
  }

  it('회원 A·B 가입·로그인 → 작성 → 비회원 공개 조회 → 닉네임 변경 반영 → 타인 수정/삭제 403 → 본인 수정·하드 삭제 전체 흐름을 무세션으로 검증한다', async () => {
    const app = buildFullApp();
    const rawPasswordA = 'AuthorPass1!';
    const rawPasswordB = 'ReaderPass2@';

    // 1. 회원 A·B 가입 및 로그인
    const regA = await request(app).post('/api/v1/members').send({
      email: 'author.a@example.com',
      rawPassword: rawPasswordA,
      nickname: '작성자에이',
    });
    const regB = await request(app).post('/api/v1/members').send({
      email: 'member.b@example.com',
      rawPassword: rawPasswordB,
      nickname: '다른회원비',
    });
    expect(regA.status).toBe(201);
    expect(regB.status).toBe(201);

    const loginA = await request(app).post('/api/v1/auth/login').send({
      email: 'author.a@example.com',
      rawPassword: rawPasswordA,
    });
    const loginB = await request(app).post('/api/v1/auth/login').send({
      email: 'member.b@example.com',
      rawPassword: rawPasswordB,
    });
    expect(loginA.status).toBe(200);
    expect(loginB.status).toBe(200);

    const tokenA = loginA.body.accessToken as string;
    const tokenB = loginB.body.accessToken as string;

    // 2. 회원 A 게시글 2건 작성 (AC47, AC62)
    const createPost1Res = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '  첫 번째 블로그 글  ', content: '첫 본문\n둘째 줄' });
    expect(createPost1Res.status).toBe(201);
    expect(createPost1Res.body.title).toBe('첫 번째 블로그 글');
    expect(createPost1Res.body.authorNickname).toBe('작성자에이');
    expect(createPost1Res.headers['set-cookie']).toBeUndefined();
    expect(JSON.stringify(createPost1Res.body)).not.toContain('author.a@example.com');
    expect(JSON.stringify(createPost1Res.body)).not.toContain(rawPasswordA);

    nowMs = baseTimeMs + 10_000;
    const createPost2Res = await request(app)
      .post('/api/v1/posts')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '두 번째 블로그 글', content: '두 번째 본문' });
    expect(createPost2Res.status).toBe(201);
    const post1Id = createPost1Res.body.id as number;
    const post2Id = createPost2Res.body.id as number;

    // 3. 비회원 단건·목록 공개 조회 (최신순, content 미포함, AC51, AC53, AC62)
    const guestDetailRes = await request(app).get(`/api/v1/posts/${String(post1Id)}`);
    expect(guestDetailRes.status).toBe(200);
    expect(guestDetailRes.body.content).toBe('첫 본문\n둘째 줄');
    expect(guestDetailRes.body.authorNickname).toBe('작성자에이');
    expect(guestDetailRes.headers['set-cookie']).toBeUndefined();

    const guestListRes = await request(app).get('/api/v1/posts?page=0&size=10');
    expect(guestListRes.status).toBe(200);
    expect(guestListRes.body.totalElements).toBe(2);
    expect(guestListRes.body.totalPages).toBe(1);
    expect(guestListRes.body.hasNext).toBe(false);
    const guestItems = guestListRes.body.items as { id: number; authorNickname: string }[];
    expect(guestItems.map((item) => item.id)).toEqual([post2Id, post1Id]);
    expect('content' in (guestItems[0] ?? {})).toBe(false);
    expect(guestListRes.headers['set-cookie']).toBeUndefined();

    // 4. 회원 A 닉네임 수정 후 비회원 게시글 조회 시 최신 닉네임 즉시 반영 확인 (ADR-0008)
    const renameRes = await request(app)
      .patch('/api/v1/members/me/nickname')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ nickname: '새닉네임에이' });
    expect(renameRes.status).toBe(200);

    const detailAfterRename = await request(app).get(`/api/v1/posts/${String(post1Id)}`);
    expect(detailAfterRename.status).toBe(200);
    expect(detailAfterRename.body.authorNickname).toBe('새닉네임에이');

    const listAfterRename = await request(app).get('/api/v1/posts');
    const renamedItems = listAfterRename.body.items as { authorNickname: string }[];
    expect(renamedItems.every((item) => item.authorNickname === '새닉네임에이')).toBe(true);

    // 5. 회원 B의 타인 게시글 수정·삭제 시도 → 403 POST_FORBIDDEN (AC57, AC61)
    const forbiddenPatchRes = await request(app)
      .patch(`/api/v1/posts/${String(post1Id)}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ title: '타인 수정 시도', content: '차단되어야 함' });
    expect(forbiddenPatchRes.status).toBe(403);
    expect(forbiddenPatchRes.body.code).toBe(PostErrorCode.POST_FORBIDDEN);
    expect(forbiddenPatchRes.headers['set-cookie']).toBeUndefined();

    const forbiddenDeleteRes = await request(app)
      .delete(`/api/v1/posts/${String(post1Id)}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(forbiddenDeleteRes.status).toBe(403);
    expect(forbiddenDeleteRes.body.code).toBe(PostErrorCode.POST_FORBIDDEN);
    expect(forbiddenDeleteRes.headers['set-cookie']).toBeUndefined();

    // 6. 회원 A 본인 게시글 수정 (200 OK 및 updatedAt 갱신, AC56)
    nowMs = baseTimeMs + 60_000;
    const ownerPatchRes = await request(app)
      .patch(`/api/v1/posts/${String(post1Id)}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '수정 완료 제목', content: '수정 완료 본문' });
    expect(ownerPatchRes.status).toBe(200);
    expect(ownerPatchRes.body).toEqual({
      id: post1Id,
      authorId: regA.body.id,
      authorNickname: '새닉네임에이',
      authorProfileImageUrl: null,
      title: '수정 완료 제목',
      content: '수정 완료 본문',
      visibility: 'PUBLIC',
      createdAt: '2026-12-18T01:00:00.000Z',
      updatedAt: '2026-12-18T01:01:00.000Z',
    });
    expect(ownerPatchRes.headers['set-cookie']).toBeUndefined();

    // 7. 회원 A 본인 게시글 하드 삭제 (204 No Content) → 단건 조회 404 및 목록 제외 확인 (AC60)
    const ownerDeleteRes = await request(app)
      .delete(`/api/v1/posts/${String(post1Id)}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerDeleteRes.status).toBe(204);
    expect(ownerDeleteRes.text).toBe('');
    expect(ownerDeleteRes.headers['set-cookie']).toBeUndefined();

    const deletedGetRes = await request(app).get(`/api/v1/posts/${String(post1Id)}`);
    expect(deletedGetRes.status).toBe(404);
    expect(deletedGetRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

    const listAfterDeleteRes = await request(app).get('/api/v1/posts');
    expect(listAfterDeleteRes.status).toBe(200);
    expect(listAfterDeleteRes.body.totalElements).toBe(1);
    const remainingItems = listAfterDeleteRes.body.items as { id: number }[];
    expect(remainingItems.map((item) => item.id)).toEqual([post2Id]);
    expect(JSON.stringify(listAfterDeleteRes.body)).not.toContain('author.a@example.com');
    expect(JSON.stringify(listAfterDeleteRes.body)).not.toContain('passwordHash');
  });
});
