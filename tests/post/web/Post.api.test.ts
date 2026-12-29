import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app.js';
import { AuthErrorCode } from '../../../src/auth/domain/AuthErrorCode.js';
import { JwtConfig } from '../../../src/auth/infrastructure/JwtConfig.js';
import { JwtTokenProvider } from '../../../src/auth/infrastructure/JwtTokenProvider.js';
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

describe('게시글 CRUD 및 작성자 인가 API (AC47–AC62)', () => {
  const secret = '0123456789abcdef0123456789abcdef';
  const baseTimeMs = Date.parse('2026-12-18T01:00:00.000Z');
  let nowMs: number;
  let memberRepository: InMemoryMemberRepository;
  let postRepository: InMemoryPostRepository;
  let postService: PostService;
  let tokenProvider: JwtTokenProvider;

  beforeEach(() => {
    nowMs = baseTimeMs;
    memberRepository = new InMemoryMemberRepository();
    postRepository = new InMemoryPostRepository();
    postService = new PostService(postRepository, memberRepository, () => new Date(nowMs));
    tokenProvider = new JwtTokenProvider(JwtConfig.create(secret, 1800), () => new Date(nowMs));
  });

  function buildApp() {
    return createApp({ postService, tokenProvider });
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

  describe('POST /api/v1/posts (게시글 작성)', () => {
    it('유효한 토큰과 제목·본문으로 작성하면 201 Created를 반환하고 민감 정보·세션 쿠키를 노출하지 않는다 (AC47, AC62)', async () => {
      const app = buildApp();
      const authorId = await createMember('writer@example.com', '작성자하나');
      const token = tokenProvider.createAccessToken(authorId);

      const res = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '  첫 번째 게시글  ', content: '첫 줄\n둘째 줄' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({
        id: 1,
        authorId,
        authorNickname: '작성자하나',
        authorProfileImageUrl: null,
        title: '첫 번째 게시글',
        content: '첫 줄\n둘째 줄',
        visibility: 'PUBLIC',
        createdAt: '2026-12-18T01:00:00.000Z',
        updatedAt: '2026-12-18T01:00:00.000Z',
      });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('writer@example.com');
      expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    });

    it.each([
      { label: '빈 제목', body: { title: '', content: '본문' } },
      { label: '공백 제목', body: { title: '   ', content: '본문' } },
      { label: '101자 제목', body: { title: '가'.repeat(101), content: '본문' } },
      { label: '빈 본문', body: { title: '제목', content: '' } },
      { label: '공백 본문', body: { title: '제목', content: '   \n\t ' } },
      { label: '10,001자 본문', body: { title: '제목', content: '본'.repeat(10_001) } },
      { label: '필드 누락', body: {} },
    ])(
      '유효하지 않은 게시글 작성 입력을 400 Bad Request로 거절한다 ($label, AC48, AC49)',
      async ({ body }) => {
        const app = buildApp();
        const authorId = await createMember('valid@example.com', '유효회원');
        const token = tokenProvider.createAccessToken(authorId);

        const res = await request(app)
          .post('/api/v1/posts')
          .set('Authorization', `Bearer ${token}`)
          .send(body);

        expect(res.status).toBe(400);
        expect(res.body.code).toBe(CommonErrorCode.INVALID_INPUT);
        expect(res.headers['set-cookie']).toBeUndefined();
      },
    );

    it('미인증·무효·만료 토큰은 401로, 미존재 회원은 404로 거절한다 (AC50)', async () => {
      const app = buildApp();

      const unauthRes = await request(app)
        .post('/api/v1/posts')
        .send({ title: '제목', content: '본문' });
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.code).toBe(AuthErrorCode.AUTHENTICATION_REQUIRED);

      const invalidRes = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', 'Bearer invalid.jwt.token')
        .send({ title: '제목', content: '본문' });
      expect(invalidRes.status).toBe(401);
      expect(invalidRes.body.code).toBe(AuthErrorCode.INVALID_TOKEN);

      const missingMemberToken = tokenProvider.createAccessToken(999);
      const notFoundRes = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${missingMemberToken}`)
        .send({ title: '제목', content: '본문' });
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(MemberErrorCode.MEMBER_NOT_FOUND);

      nowMs = baseTimeMs + 1800 * 1000;
      const expiredRes = await request(app)
        .post('/api/v1/posts')
        .set('Authorization', `Bearer ${missingMemberToken}`)
        .send({ title: '제목', content: '본문' });
      expect(expiredRes.status).toBe(401);
      expect(expiredRes.body.code).toBe(AuthErrorCode.EXPIRED_TOKEN);
    });
  });

  describe('GET /api/v1/posts & GET /api/v1/posts/:postId (공개 조회)', () => {
    it('비회원도 게시글 단건 조회(200 OK)와 기본/지정 페이징 목록 조회(200 OK)를 수행할 수 있다 (AC51, AC53, AC54, AC62)', async () => {
      const app = buildApp();
      const authorA = await createMember('a@example.com', '작성자에이');
      const authorB = await createMember('b@example.com', '작성자비');

      await postService.create(authorA, '글1', '본문1');
      nowMs = baseTimeMs + 1000;
      await postService.create(authorA, '글2', '본문2');
      nowMs = baseTimeMs + 2000;
      const latest = await postService.create(authorB, '글3', '본문3');

      // 비회원 단건 조회
      const detailRes = await request(app).get(`/api/v1/posts/${String(latest.id)}`);
      expect(detailRes.status).toBe(200);
      expect(detailRes.body).toEqual({
        id: latest.id,
        authorId: authorB,
        authorNickname: '작성자비',
        authorProfileImageUrl: null,
        title: '글3',
        content: '본문3',
        visibility: 'PUBLIC',
        createdAt: '2026-12-18T01:00:02.000Z',
        updatedAt: '2026-12-18T01:00:02.000Z',
      });
      expect(detailRes.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(detailRes.body)).not.toContain('b@example.com');
      expect(JSON.stringify(detailRes.body)).not.toContain('passwordHash');

      // 비회원 기본 페이징 목록 조회 (page=0, size=20)
      const defaultListRes = await request(app).get('/api/v1/posts');
      expect(defaultListRes.status).toBe(200);
      expect(defaultListRes.body.page).toBe(0);
      expect(defaultListRes.body.size).toBe(20);
      expect(defaultListRes.body.totalElements).toBe(3);
      expect(defaultListRes.body.totalPages).toBe(1);
      expect(defaultListRes.body.hasNext).toBe(false);
      const defaultItems = defaultListRes.body.items as {
        id: number;
        authorProfileImageUrl: string | null;
      }[];
      expect(defaultItems.map((item) => item.id)).toEqual([3, 2, 1]);
      expect(defaultItems[0]?.authorProfileImageUrl).toBeNull();
      expect('content' in (defaultItems[0] ?? {})).toBe(false);
      expect(defaultListRes.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(defaultListRes.body)).not.toContain('a@example.com');
      expect(JSON.stringify(defaultListRes.body)).not.toContain('passwordHash');

      // 지정 페이징 및 범위 초과 빈 페이지
      const page0Res = await request(app).get('/api/v1/posts?page=0&size=2');
      expect(page0Res.status).toBe(200);
      const page0Items = page0Res.body.items as { id: number }[];
      expect(page0Items.map((item) => item.id)).toEqual([3, 2]);
      expect(page0Res.body.totalPages).toBe(2);
      expect(page0Res.body.hasNext).toBe(true);

      const emptyPageRes = await request(app).get('/api/v1/posts?page=2&size=2');
      expect(emptyPageRes.status).toBe(200);
      expect(emptyPageRes.body).toEqual({
        items: [],
        page: 2,
        size: 2,
        totalElements: 3,
        totalPages: 2,
        hasNext: false,
      });
    });

    it('미존재 게시글 단건 조회는 404 POST_NOT_FOUND, 잘못된 postId는 400으로 거절한다 (AC52)', async () => {
      const app = buildApp();

      const notFoundRes = await request(app).get('/api/v1/posts/999');
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      for (const badId of ['0', '-1', 'abc', '1.5', '99999999999999999999']) {
        const badRes = await request(app).get(`/api/v1/posts/${badId}`);
        expect(badRes.status).toBe(400);
        expect(badRes.body.code).toBe(CommonErrorCode.INVALID_INPUT);
      }
    });

    it.each([
      '?page=-1',
      '?page=01',
      '?page=abc',
      '?page=1.5',
      '?page=',
      '?size=0',
      '?size=101',
      '?size=abc',
      '?size=',
      '?page=0&page=1',
    ])('유효하지 않은 목록 쿼리(%s)를 400 Bad Request로 거절한다 (AC55, AC109)', async (query) => {
      const app = buildApp();
      const res = await request(app).get(`/api/v1/posts${query}`);
      expect(res.status).toBe(400);
      expect(res.body.code).toBe(CommonErrorCode.INVALID_INPUT);
      expect(res.headers['set-cookie']).toBeUndefined();
    });
  });

  describe('PATCH /api/v1/posts/:postId (게시글 수정)', () => {
    it('작성자 본인이 수정하면 200 OK와 갱신된 제목·본문·updatedAt을 반환한다 (AC56, AC62)', async () => {
      const app = buildApp();
      const ownerId = await createMember('owner@example.com', '소유자1');
      const token = tokenProvider.createAccessToken(ownerId);
      const created = await postService.create(ownerId, '원래 제목', '원래 본문');

      nowMs = baseTimeMs + 30_000;
      const res = await request(app)
        .patch(`/api/v1/posts/${String(created.id)}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '  수정된 제목  ', content: '수정된 본문' });

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        id: created.id,
        authorId: ownerId,
        authorNickname: '소유자1',
        authorProfileImageUrl: null,
        title: '수정된 제목',
        content: '수정된 본문',
        visibility: 'PUBLIC',
        createdAt: '2026-12-18T01:00:00.000Z',
        updatedAt: '2026-12-18T01:00:30.000Z',
      });
      expect(res.headers['set-cookie']).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('owner@example.com');

      nowMs = baseTimeMs + 60_000;
      const putRes = await request(app)
        .put(`/api/v1/posts/${String(created.id)}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: 'PUT 수정 제목', content: 'PUT 수정 본문', visibility: 'PRIVATE' });
      expect(putRes.status).toBe(200);
      expect(putRes.body).toEqual({
        id: created.id,
        authorId: ownerId,
        authorNickname: '소유자1',
        authorProfileImageUrl: null,
        title: 'PUT 수정 제목',
        content: 'PUT 수정 본문',
        visibility: 'PRIVATE',
        createdAt: '2026-12-18T01:00:00.000Z',
        updatedAt: '2026-12-18T01:01:00.000Z',
      });
    });

    it('타인의 수정 요청은 403 POST_FORBIDDEN으로 거절하고 게시글을 변경하지 않는다 (AC57)', async () => {
      const app = buildApp();
      const ownerId = await createMember('owner@example.com', '소유자1');
      const otherId = await createMember('other@example.com', '타인회원2');
      const otherToken = tokenProvider.createAccessToken(otherId);
      const created = await postService.create(ownerId, '원래 제목', '원래 본문');

      const res = await request(app)
        .patch(`/api/v1/posts/${String(created.id)}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ title: '탈취 제목', content: '탈취 본문' });

      expect(res.status).toBe(403);
      expect(res.body.code).toBe(PostErrorCode.POST_FORBIDDEN);
      expect(res.headers['set-cookie']).toBeUndefined();

      const reloaded = await request(app).get(`/api/v1/posts/${String(created.id)}`);
      expect(reloaded.body.title).toBe('원래 제목');
    });

    it('미인증은 401, 미존재는 404, 정책 위반·잘못된 postId는 400으로 거절한다 (AC58, AC59)', async () => {
      const app = buildApp();
      const ownerId = await createMember('owner@example.com', '소유자1');
      const token = tokenProvider.createAccessToken(ownerId);
      const created = await postService.create(ownerId, '제목', '본문');

      const unauthRes = await request(app)
        .patch(`/api/v1/posts/${String(created.id)}`)
        .send({ title: '수정', content: '본문' });
      expect(unauthRes.status).toBe(401);

      const notFoundRes = await request(app)
        .patch('/api/v1/posts/999')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '수정', content: '본문' });
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const badIdRes = await request(app)
        .patch('/api/v1/posts/abc')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '수정', content: '본문' });
      expect(badIdRes.status).toBe(400);

      const badBodyRes = await request(app)
        .patch(`/api/v1/posts/${String(created.id)}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '   ', content: '본문' });
      expect(badBodyRes.status).toBe(400);
    });
  });

  describe('DELETE /api/v1/posts/:postId (게시글 하드 삭제)', () => {
    it('작성자 본인이 삭제하면 204 No Content를 반환하고 이후 단건 조회(404)·목록에서 제외된다 (AC60, AC62)', async () => {
      const app = buildApp();
      const ownerId = await createMember('owner@example.com', '삭제소유자');
      const token = tokenProvider.createAccessToken(ownerId);
      const created = await postService.create(ownerId, '삭제할 글', '본문');

      const deleteRes = await request(app)
        .delete(`/api/v1/posts/${String(created.id)}`)
        .set('Authorization', `Bearer ${token}`);
      expect(deleteRes.status).toBe(204);
      expect(deleteRes.text).toBe('');
      expect(deleteRes.headers['set-cookie']).toBeUndefined();

      const getRes = await request(app).get(`/api/v1/posts/${String(created.id)}`);
      expect(getRes.status).toBe(404);
      expect(getRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const listRes = await request(app).get('/api/v1/posts');
      expect(listRes.body.totalElements).toBe(0);
      expect(listRes.body.items).toEqual([]);
    });

    it('타인은 403 POST_FORBIDDEN, 미인증은 401, 미존재는 404, 잘못된 postId는 400으로 거절한다 (AC61)', async () => {
      const app = buildApp();
      const ownerId = await createMember('owner@example.com', '주인1');
      const otherId = await createMember('other@example.com', '타인2');
      const ownerToken = tokenProvider.createAccessToken(ownerId);
      const otherToken = tokenProvider.createAccessToken(otherId);
      const created = await postService.create(ownerId, '보호할 글', '본문');

      const forbiddenRes = await request(app)
        .delete(`/api/v1/posts/${String(created.id)}`)
        .set('Authorization', `Bearer ${otherToken}`);
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.code).toBe(PostErrorCode.POST_FORBIDDEN);
      expect((await request(app).get(`/api/v1/posts/${String(created.id)}`)).status).toBe(200);

      const unauthRes = await request(app).delete(`/api/v1/posts/${String(created.id)}`);
      expect(unauthRes.status).toBe(401);

      const notFoundRes = await request(app)
        .delete('/api/v1/posts/999')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe(PostErrorCode.POST_NOT_FOUND);

      const badIdRes = await request(app)
        .delete('/api/v1/posts/0')
        .set('Authorization', `Bearer ${ownerToken}`);
      expect(badIdRes.status).toBe(400);
    });
  });
});
