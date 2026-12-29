import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
import { CommentService } from '../../../src/comment/application/CommentService.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';
import { CommonErrorCode } from '../../../src/common/exception/CommonErrorCode.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';
import { PostService } from '../../../src/post/application/PostService.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { PostVisibility } from '../../../src/post/domain/PostVisibility.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('게시글 공개 범위 및 내 게시글 목록 API (AC89–AC104)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-21T01:00:00.000Z');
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
    postService = new PostService(postRepository, memberRepository, () => new Date(nowMs));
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
        PasswordHash.create('$2b$10$secretpasswordhashvalue'),
        Nickname.create(nickname),
      ),
    );
    if (saved.id === null) {
      throw new Error('saved member id must not be null');
    }
    return saved.id;
  }

  describe('작성·수정 시 visibility 처리 (AC89–AC92)', () => {
    it('작성 시 visibility 생략은 PUBLIC, 지정은 PRIVATE로 저장하고 수정 시 생략 유지·전달 전환을 처리한다', async () => {
      const app = buildApp();
      const authorId = await createMember('vis@example.com', '공개회원1');
      const token = tokenProvider.createAccessToken(authorId);

      const defaultRes = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '기본 공개 게시글', content: '본문' });
      expect(defaultRes.status).toBe(201);
      expect(defaultRes.body.visibility).toBe('PUBLIC');
      expect(defaultRes.headers['set-cookie']).toBeUndefined();

      const privateRes = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '비공개 게시글', content: '비밀 본문', visibility: 'PRIVATE' });
      expect(privateRes.status).toBe(201);
      expect(privateRes.body.visibility).toBe('PRIVATE');
      const privatePostId = privateRes.body.id as number;

      nowMs = baseTimeMs + 10_000;
      const keepPrivateRes = await request(app)
        .patch(`/api/v1/posts/${String(privatePostId)}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '비공개 제목 수정', content: '비밀 본문 수정' });
      expect(keepPrivateRes.status).toBe(200);
      expect(keepPrivateRes.body.visibility).toBe('PRIVATE');
      expect(keepPrivateRes.body.updatedAt).toBe('2026-12-21T01:00:10.000Z');

      nowMs = baseTimeMs + 20_000;
      const toPublicRes = await request(app)
        .patch(`/api/v1/posts/${String(privatePostId)}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '공개 전환 제목', content: '공개 본문', visibility: 'PUBLIC' });
      expect(toPublicRes.status).toBe(200);
      expect(toPublicRes.body.visibility).toBe('PUBLIC');
      expect(toPublicRes.body.updatedAt).toBe('2026-12-21T01:00:20.000Z');
    });

    it.each(['SECRET', 'public', '', 123, null])(
      '작성·수정 요청에 허용되지 않은 visibility(%s)가 전달되면 400 Bad Request로 거절한다 (AC91)',
      async (badVisibility) => {
        const app = buildApp();
        const authorId = await createMember('badvis@example.com', '오류회원1');
        const token = tokenProvider.createAccessToken(authorId);
        const created = await postService.create(authorId, '기존 제목', '기존 본문');

        const createRes = await request(app)
          .post('/api/v1/posts')
          .set('Authorization', `Bearer ${token}`)
          .send({ title: '제목', content: '본문', visibility: badVisibility });
        expect(createRes.status).toBe(400);
        expect(createRes.body.code).toBe(CommonErrorCode.INVALID_INPUT);

        const updateRes = await request(app)
          .patch(`/api/v1/posts/${String(created.id)}`)
          .set('Authorization', `Bearer ${token}`)
          .send({ title: '수정', content: '본문', visibility: badVisibility });
        expect(updateRes.status).toBe(400);
        expect(updateRes.body.code).toBe(CommonErrorCode.INVALID_INPUT);
      },
    );
  });

  describe('공개 게시글 목록 및 내 게시글 목록 조회 (AC93–AC97, AC104)', () => {
    it('GET /api/v1/posts는 PUBLIC만 반환하고 GET /api/v1/posts/me는 본인 전체·필터 목록을 반환한다', async () => {
      const app = buildApp();
      const authorA = await createMember('authora@example.com', '작성자하나');
      const authorB = await createMember('authorb@example.com', '작성자둘');
      const tokenA = tokenProvider.createAccessToken(authorA);

      const p1 = await postService.create(authorA, 'A 공개1', '본문1', PostVisibility.PUBLIC);
      nowMs = baseTimeMs + 1000;
      const p2 = await postService.create(authorA, 'A 비공개1', '비밀1', PostVisibility.PRIVATE);
      nowMs = baseTimeMs + 2000;
      const p3 = await postService.create(authorB, 'B 공개1', '타인본문', PostVisibility.PUBLIC);
      nowMs = baseTimeMs + 3000;
      const p4 = await postService.create(authorA, 'A 비공개2', '비밀2', PostVisibility.PRIVATE);

      // 공개 목록: 작성자 A 토큰을 보내더라도 PUBLIC만 노출
      const publicListRes = await request(app)
        .get('/api/v1/posts')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(publicListRes.status).toBe(200);
      expect(publicListRes.body.totalElements).toBe(2);
      expect(publicListRes.body.totalPages).toBe(1);
      expect(
        (publicListRes.body.items as { id: number; visibility: string }[]).map((item) => ({
          id: item.id,
          visibility: item.visibility,
        })),
      ).toEqual([
        { id: p3.id, visibility: 'PUBLIC' },
        { id: p1.id, visibility: 'PUBLIC' },
      ]);

      // 내 게시글 목록 (필터 생략 -> 본인 PUBLIC+PRIVATE 전체, 타인 제외, content 미포함)
      const myAllRes = await request(app)
        .get('/api/v1/posts/me')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(myAllRes.status).toBe(200);
      expect(myAllRes.body.totalElements).toBe(3);
      expect(myAllRes.body.totalPages).toBe(1);
      const myItems = myAllRes.body.items as { id: number; visibility: string }[];
      expect(myItems.map((item) => ({ id: item.id, visibility: item.visibility }))).toEqual([
        { id: p4.id, visibility: 'PRIVATE' },
        { id: p2.id, visibility: 'PRIVATE' },
        { id: p1.id, visibility: 'PUBLIC' },
      ]);
      expect('content' in (myItems[0] ?? {})).toBe(false);
      expect(myAllRes.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(myAllRes.body)).not.toContain('authora@example.com');
      expect(JSON.stringify(myAllRes.body)).not.toContain('passwordHash');

      // 내 게시글 목록 필터: PUBLIC / PRIVATE + 페이징
      const myPublicRes = await request(app)
        .get('/api/v1/posts/me?visibility=PUBLIC')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(myPublicRes.status).toBe(200);
      expect(myPublicRes.body.totalElements).toBe(1);
      expect((myPublicRes.body.items as { id: number }[]).map((item) => item.id)).toEqual([p1.id]);

      const myPrivateRes = await request(app)
        .get('/api/v1/posts/me?visibility=PRIVATE&page=0&size=1')
        .set('Authorization', `Bearer ${tokenA}`);
      expect(myPrivateRes.status).toBe(200);
      expect(myPrivateRes.body.totalElements).toBe(2);
      expect(myPrivateRes.body.totalPages).toBe(2);
      expect(myPrivateRes.body.hasNext).toBe(true);
      expect((myPrivateRes.body.items as { id: number }[]).map((item) => item.id)).toEqual([p4.id]);
    });

    it.each([
      '?visibility=SECRET',
      '?visibility=public',
      '?visibility=',
      '?visibility=PUBLIC&visibility=PRIVATE',
      '?page=-1',
      '?size=101',
    ])(
      'GET /api/v1/posts/me의 잘못된 쿼리(%s)를 400 Bad Request로 거절한다 (AC96)',
      async (query) => {
        const app = buildApp();
        const authorId = await createMember('qerr@example.com', '쿼리오류1');
        const token = tokenProvider.createAccessToken(authorId);

        const res = await request(app)
          .get(`/api/v1/posts/me${query}`)
          .set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(400);
        expect(res.body.code).toBe(CommonErrorCode.INVALID_INPUT);
      },
    );

    it('GET /api/v1/posts/me는 미인증·무효·만료 토큰을 401, 탈퇴·미존재 회원을 404 MEMBER_NOT_FOUND로 거절한다 (AC97)', async () => {
      const app = buildApp();
      const memberId = await createMember('meauth@example.com', '인증회원1');
      const token = tokenProvider.createAccessToken(memberId);

      const unauthRes = await request(app).get('/api/v1/posts/me');
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);

      const invalidRes = await request(app)
        .get('/api/v1/posts/me')
        .set('Authorization', 'Bearer bad.token');
      expect(invalidRes.status).toBe(401);
      expect(invalidRes.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

      const missingRes = await request(app)
        .get('/api/v1/posts/me')
        .set('Authorization', `Bearer ${tokenProvider.createAccessToken(999)}`);
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

      const member = await memberRepository.findById(memberId);
      if (member === null) {
        throw new Error('member must exist');
      }
      member.withdraw(new Date(baseTimeMs + 5_000));
      await memberRepository.save(member);

      const withdrawnRes = await request(app)
        .get('/api/v1/posts/me')
        .set('Authorization', `Bearer ${token}`);
      expect(withdrawnRes.status).toBe(404);
      expect(withdrawnRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

      nowMs = baseTimeMs + 1801 * 1000;
      const expiredRes = await request(app)
        .get('/api/v1/posts/me')
        .set('Authorization', `Bearer ${token}`);
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    });
  });

  describe('비공개 게시글 단건·댓글 접근 제어 및 선택적 인증 엄격 검증 (AC98–AC103)', () => {
    it('PRIVATE 게시글의 단건·댓글 조회·댓글 작성은 활성 작성자 본인만 허용하고 비회원·타인·탈퇴 작성자는 404 POST_NOT_FOUND로 은닉한다', async () => {
      const app = buildApp();
      const ownerId = await createMember('owner@example.com', '비공개주인');
      const otherId = await createMember('other@example.com', '타인회원2');
      const ownerToken = tokenProvider.createAccessToken(ownerId);
      const otherToken = tokenProvider.createAccessToken(otherId);

      const privatePost = await postService.create(
        ownerId,
        '비밀 제목',
        '비밀 본문',
        PostVisibility.PRIVATE,
      );

      // 작성자 본인: 단건 조회(200), 댓글 작성(201), 댓글 목록 조회(200)
      const ownerDetail = await request(app)
        .get(`/api/v1/posts/${String(privatePost.id)}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerDetail.status).toBe(200);
      expect(ownerDetail.body.visibility).toBe('PRIVATE');

      const ownerComment = await request(app)
        .post(`/api/v1/posts/${String(privatePost.id)}/comments`)
        .set('Authorization', `Bearer ${ownerToken}`)
        .send({ content: '본인 비밀 댓글' });
      expect(ownerComment.status).toBe(201);

      const ownerComments = await request(app)
        .get(`/api/v1/posts/${String(privatePost.id)}/comments`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(ownerComments.status).toBe(200);
      expect(ownerComments.body.totalElements).toBe(1);

      // 비회원 & 타인: 모두 404 POST_NOT_FOUND 은닉
      const guestDetail = await request(app).get(`/api/v1/posts/${String(privatePost.id)}`);
      expect(guestDetail.status).toBe(404);
      expect(guestDetail.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const otherDetail = await request(app)
        .get(`/api/v1/posts/${String(privatePost.id)}`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(otherDetail.status).toBe(404);
      expect(otherDetail.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const guestComments = await request(app).get(
        `/api/v1/posts/${String(privatePost.id)}/comments`,
      );
      expect(guestComments.status).toBe(404);
      expect(guestComments.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const otherComments = await request(app)
        .get(`/api/v1/posts/${String(privatePost.id)}/comments`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(otherComments.status).toBe(404);
      expect(otherComments.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const otherCommentCreate = await request(app)
        .post(`/api/v1/posts/${String(privatePost.id)}/comments`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ content: '타인 침입 시도' });
      expect(otherCommentCreate.status).toBe(404);
      expect(otherCommentCreate.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      // 작성자 탈퇴 후 잔여 토큰으로 비공개 게시글·댓글 조회 시도 -> 404 POST_NOT_FOUND
      const owner = await memberRepository.findById(ownerId);
      if (owner === null) {
        throw new Error('owner must exist');
      }
      owner.withdraw(new Date(baseTimeMs + 5_000));
      await memberRepository.save(owner);

      const withdrawnDetail = await request(app)
        .get(`/api/v1/posts/${String(privatePost.id)}`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(withdrawnDetail.status).toBe(404);
      expect(withdrawnDetail.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const withdrawnComments = await request(app)
        .get(`/api/v1/posts/${String(privatePost.id)}/comments`)
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(withdrawnComments.status).toBe(404);
      expect(withdrawnComments.body.code).toBe(PostErrorCode.POST_NOT_FOUND);
    });

    it('단건·댓글 목록 조회에 무효·만료 Authorization 헤더가 전달되면 공개 여부와 무관하게 401로 거절한다 (AC103)', async () => {
      const app = buildApp();
      const authorId = await createMember('optauth@example.com', '선택인증1');
      const token = tokenProvider.createAccessToken(authorId);
      const publicPost = await postService.create(authorId, '공개 글', '공개 본문');

      const invalidDetail = await request(app)
        .get(`/api/v1/posts/${String(publicPost.id)}`)
        .set('Authorization', 'Bearer invalid.jwt.token');
      expect(invalidDetail.status).toBe(401);
      expect(invalidDetail.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

      const invalidComments = await request(app)
        .get(`/api/v1/posts/${String(publicPost.id)}/comments`)
        .set('Authorization', 'Basic wrong-scheme');
      expect(invalidComments.status).toBe(401);
      expect(invalidComments.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

      nowMs = baseTimeMs + 1801 * 1000;
      const expiredDetail = await request(app)
        .get(`/api/v1/posts/${String(publicPost.id)}`)
        .set('Authorization', `Bearer ${token}`);
      expect(expiredDetail.status).toBe(401);
      expect(expiredDetail.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);

      const expiredComments = await request(app)
        .get(`/api/v1/posts/${String(publicPost.id)}/comments`)
        .set('Authorization', `Bearer ${token}`);
      expect(expiredComments.status).toBe(401);
      expect(expiredComments.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    });
  });
});
