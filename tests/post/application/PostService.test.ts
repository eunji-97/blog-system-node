import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommentDeletionEventListener } from '../../../src/comment/application/CommentDeletionEventListener.js';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';
import {
  toPostDetailResult,
  toPostSummaryResult,
} from '../../../src/post/application/PostResult.js';
import { PostService } from '../../../src/post/application/PostService.js';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { PostVisibility } from '../../../src/post/domain/PostVisibility.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('PostService', () => {
  const baseTimeMs = Date.parse('2026-12-18T01:00:00.000Z');
  let nowMs: number;
  let postRepository: InMemoryPostRepository;
  let memberRepository: InMemoryMemberRepository;
  let postService: PostService;

  beforeEach(() => {
    nowMs = baseTimeMs;
    postRepository = new InMemoryPostRepository();
    memberRepository = new InMemoryMemberRepository();
    postService = new PostService(postRepository, memberRepository, () => new Date(nowMs));
  });

  async function saveMember(email: string, nickname: string): Promise<number> {
    const saved = await memberRepository.save(
      Member.register(
        Email.create(email),
        PasswordHash.create('$2b$10$postservicehash'),
        Nickname.create(nickname),
      ),
    );
    if (saved.id === null) {
      throw new Error('saved member id must not be null');
    }
    return saved.id;
  }

  describe('create (게시글 작성)', () => {
    it('존재하는 작성자가 유효한 제목·본문으로 게시글을 작성하면 상세 결과를 반환한다 (R25–R29, AC47)', async () => {
      const authorId = await saveMember('author@example.com', '작성자하나');

      const created = await postService.create(authorId, '  새 게시글 제목  ', '첫 줄\n둘째 줄');

      expect(created).toEqual({
        id: 1,
        authorId,
        authorNickname: '작성자하나',
        title: '새 게시글 제목',
        content: '첫 줄\n둘째 줄',
        visibility: PostVisibility.PUBLIC,
        createdAt: new Date(baseTimeMs),
        updatedAt: new Date(baseTimeMs),
      });
    });

    it('visibility를 PRIVATE로 지정하면 비공개 게시글을 생성하고 잘못된 값은 INVALID_POST_VISIBILITY로 거절한다 (R46, R47, AC90, AC91)', async () => {
      const authorId = await saveMember('privateauthor@example.com', '비공개작성자');

      const created = await postService.create(
        authorId,
        '비공개 제목',
        '비공개 본문',
        PostVisibility.PRIVATE,
      );
      expect(created.visibility).toBe(PostVisibility.PRIVATE);

      await expect(
        postService.create(authorId, '제목', '본문', 'SECRET' as unknown as PostVisibility),
      ).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_VISIBILITY,
      });
    });

    it('기본 시계(clock 미주입)로도 게시글 작성 시각을 생성한다', async () => {
      const authorId = await saveMember('clock@example.com', '시계회원');
      const serviceWithDefaultClock = new PostService(postRepository, memberRepository);

      const beforeMs = Date.now();
      const created = await serviceWithDefaultClock.create(authorId, '기본 시계 제목', '본문');
      const afterMs = Date.now();

      expect(created.createdAt.getTime()).toBeGreaterThanOrEqual(beforeMs);
      expect(created.createdAt.getTime()).toBeLessThanOrEqual(afterMs);
    });

    it('존재하지 않는 회원의 게시글 작성 요청을 MEMBER_NOT_FOUND로 거절한다 (R29, AC50)', async () => {
      await expect(postService.create(999, '제목', '본문')).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
    });

    it('제목·본문 정책 위반을 각각 INVALID_POST_TITLE, INVALID_POST_CONTENT로 거절한다 (AC48, AC49)', async () => {
      const authorId = await saveMember('valid@example.com', '유효회원');

      await expect(postService.create(authorId, '   ', '본문')).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_TITLE,
      });
      await expect(postService.create(authorId, '제목', '   \n  ')).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_CONTENT,
      });
    });
  });

  describe('findById (게시글 단건 조회)', () => {
    it('존재하는 게시글을 작성자의 최신 닉네임과 함께 조회한다 (AC51)', async () => {
      const authorId = await saveMember('reader@example.com', '초기닉네임');
      const created = await postService.create(authorId, '조회 제목', '조회 본문');

      const author = await memberRepository.findById(authorId);
      author?.changeNickname(Nickname.create('변경닉네임'));
      if (author !== null) {
        await memberRepository.save(author);
      }

      const found = await postService.findById(created.id);
      expect(found.id).toBe(created.id);
      expect(found.authorNickname).toBe('변경닉네임');
      expect(found.content).toBe('조회 본문');
    });

    it('미존재 게시글은 POST_NOT_FOUND로, 잘못된 식별자는 INVALID_POST_ID로 거절한다 (AC52)', async () => {
      await expect(postService.findById(999)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
      await expect(postService.findById(0)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_ID,
      });
      await expect(postService.findById(-1)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_ID,
      });
      await expect(postService.findById(1.5)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_ID,
      });
    });

    it('PRIVATE 게시글은 활성 작성자 본인만 조회할 수 있고 비회원·타인·탈퇴 작성자는 POST_NOT_FOUND로 은닉한다 (R50, AC98–AC100)', async () => {
      const ownerId = await saveMember('privateowner@example.com', '비공개주인');
      const otherId = await saveMember('privateother@example.com', '타인열람자');
      const privatePost = await postService.create(
        ownerId,
        '비밀 제목',
        '비밀 본문',
        PostVisibility.PRIVATE,
      );

      const ownerView = await postService.findById(privatePost.id, ownerId);
      expect(ownerView.id).toBe(privatePost.id);
      expect(ownerView.authorNickname).toBe('비공개주인');
      expect(ownerView.visibility).toBe(PostVisibility.PRIVATE);

      await expect(postService.findById(privatePost.id)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
      await expect(postService.findById(privatePost.id, otherId)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });

      const owner = await memberRepository.findById(ownerId);
      if (owner === null) {
        throw new Error('owner must exist');
      }
      owner.withdraw(new Date(baseTimeMs + 5_000));
      await memberRepository.save(owner);

      await expect(postService.findById(privatePost.id, ownerId)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
    });
  });

  describe('findPage (게시글 목록 페이징 조회)', () => {
    it('기본 페이징(page=1, size=10)과 지정 페이징으로 최신순 요약 목록을 반환하고 작성자를 일괄 조회한다 (R31, AC53, AC54)', async () => {
      const authorA = await saveMember('a@example.com', '작성자에이');
      const authorB = await saveMember('b@example.com', '작성자비');

      const findAllByIdsSpy = vi.spyOn(memberRepository, 'findAllByIds');

      const empty = await postService.findPage();
      expect(empty).toEqual({
        items: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
        hasNext: false,
      });
      expect(findAllByIdsSpy).not.toHaveBeenCalled();

      await postService.create(authorA, '글1', '본문1');
      nowMs = baseTimeMs + 1000;
      await postService.create(authorA, '비공개글', '비밀본문', PostVisibility.PRIVATE);
      nowMs = baseTimeMs + 1500;
      await postService.create(authorA, '글2', '본문2');
      nowMs = baseTimeMs + 2000;
      await postService.create(authorB, '글3', '본문3');

      const page0 = await postService.findPage(0, 2);
      expect(page0.page).toBe(0);
      expect(page0.size).toBe(2);
      expect(page0.totalElements).toBe(3);
      expect(page0.totalPages).toBe(2);
      expect(page0.hasNext).toBe(true);
      expect(
        page0.items.map((item) => ({
          id: item.id,
          authorNickname: item.authorNickname,
          visibility: item.visibility,
        })),
      ).toEqual([
        { id: 4, authorNickname: '작성자비', visibility: PostVisibility.PUBLIC },
        { id: 3, authorNickname: '작성자에이', visibility: PostVisibility.PUBLIC },
      ]);
      expect('content' in (page0.items[0] ?? {})).toBe(false);

      const page1 = await postService.findPage(1, 2);
      expect(page1.hasNext).toBe(false);
      expect(page1.items.map((item) => item.id)).toEqual([1]);

      const defaultPage = await postService.findPage();
      expect(defaultPage.items).toHaveLength(3);
      expect(defaultPage.hasNext).toBe(false);
      expect(findAllByIdsSpy).toHaveBeenLastCalledWith([authorB, authorA]);

      const maxBoundaryPage = await postService.findPage(0, 100);
      expect(maxBoundaryPage.size).toBe(100);
      expect(maxBoundaryPage.totalPages).toBe(1);
      expect(maxBoundaryPage.hasNext).toBe(false);

      const minBoundaryPage = await postService.findPage(0, 1);
      expect(minBoundaryPage.size).toBe(1);
      expect(minBoundaryPage.totalPages).toBe(3);
      expect(minBoundaryPage.hasNext).toBe(true);
    });

    it('목록·단건 조회 시 탈퇴하거나 미존재 작성자의 닉네임을 탈퇴한 회원으로 표시한다 (R45, AC87)', async () => {
      const activeAuthorId = await saveMember('withdrawnpost@example.com', '곧탈퇴회원');
      const postByWithdrawn = await postService.create(activeAuthorId, '탈퇴전글', '본문');
      const member = await memberRepository.findById(activeAuthorId);
      if (member === null) {
        throw new Error('member must exist');
      }
      member.withdraw(new Date(baseTimeMs + 10_000));
      await memberRepository.save(member);

      const orphanPost = await postRepository.save(
        Post.create(
          777,
          PostTitle.create('고아 게시글'),
          PostContent.create('본문'),
          new Date(baseTimeMs + 20_000),
        ),
      );

      const detailWithdrawn = await postService.findById(postByWithdrawn.id);
      expect(detailWithdrawn.authorNickname).toBe('탈퇴한 회원');

      if (orphanPost.id === null) {
        throw new Error('orphanPost.id must not be null');
      }
      const detailOrphan = await postService.findById(orphanPost.id);
      expect(detailOrphan.authorNickname).toBe('탈퇴한 회원');

      const page = await postService.findPage(0, 10);
      expect(page.items.map((item) => item.authorNickname)).toEqual(['탈퇴한 회원', '탈퇴한 회원']);

      // 탈퇴한 회원의 잔여 토큰으로 작성·수정·삭제 요청 시 MEMBER_NOT_FOUND로 차단 (AC85)
      await expect(postService.create(activeAuthorId, '새글', '본문')).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
      await expect(
        postService.update(activeAuthorId, postByWithdrawn.id, '수정제목', '수정본문'),
      ).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
      await expect(postService.delete(activeAuthorId, postByWithdrawn.id)).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
    });

    it.each([
      { label: 'page 음수', page: -1, size: 20 },
      { label: 'page 소수', page: 0.5, size: 20 },
      { label: 'size 0', page: 0, size: 0 },
      { label: 'size 101 초과', page: 0, size: 101 },
      { label: 'size 소수', page: 0, size: 10.5 },
    ])(
      '유효하지 않은 페이징 파라미터($label)를 INVALID_PAGINATION으로 거절한다 (AC55)',
      async ({ page, size }) => {
        await expect(postService.findPage(page, size)).rejects.toMatchObject({
          errorCode: PostErrorCode.INVALID_PAGINATION,
        });
      },
    );
  });

  describe('findMyPage (내 게시글 목록 페이징 조회)', () => {
    it('활성 회원의 본인 게시글을 전체 또는 visibility 필터로 최신순 페이징 조회한다 (R49, AC94, AC95)', async () => {
      const authorA = await saveMember('mya@example.com', '내글회원1');
      const authorB = await saveMember('myb@example.com', '타인회원2');

      const emptyMine = await postService.findMyPage(authorA);
      expect(emptyMine).toEqual({
        items: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
        hasNext: false,
      });

      await postService.create(authorA, 'A 공개1', '본문', PostVisibility.PUBLIC);
      nowMs = baseTimeMs + 1000;
      await postService.create(authorA, 'A 비공개1', '비밀1', PostVisibility.PRIVATE);
      nowMs = baseTimeMs + 2000;
      await postService.create(authorB, 'B 공개1', '타인본문', PostVisibility.PUBLIC);
      nowMs = baseTimeMs + 3000;
      await postService.create(authorA, 'A 비공개2', '비밀2', PostVisibility.PRIVATE);

      const allMinePage0 = await postService.findMyPage(authorA, 0, 2);
      expect(allMinePage0.page).toBe(0);
      expect(allMinePage0.size).toBe(2);
      expect(allMinePage0.totalElements).toBe(3);
      expect(allMinePage0.totalPages).toBe(2);
      expect(allMinePage0.hasNext).toBe(true);
      expect(
        allMinePage0.items.map((item) => ({
          id: item.id,
          authorNickname: item.authorNickname,
          visibility: item.visibility,
        })),
      ).toEqual([
        { id: 4, authorNickname: '내글회원1', visibility: PostVisibility.PRIVATE },
        { id: 2, authorNickname: '내글회원1', visibility: PostVisibility.PRIVATE },
      ]);
      expect('content' in (allMinePage0.items[0] ?? {})).toBe(false);

      const allMinePage1 = await postService.findMyPage(authorA, 1, 2);
      expect(allMinePage1.hasNext).toBe(false);
      expect(allMinePage1.items.map((item) => item.id)).toEqual([1]);

      const defaultMine = await postService.findMyPage(authorA);
      expect(defaultMine.items).toHaveLength(3);
      expect(defaultMine.page).toBe(0);
      expect(defaultMine.size).toBe(20);
      expect(defaultMine.hasNext).toBe(false);

      const publicMine = await postService.findMyPage(authorA, 0, 10, PostVisibility.PUBLIC);
      expect(publicMine.totalElements).toBe(1);
      expect(publicMine.hasNext).toBe(false);
      expect(publicMine.items.map((item) => item.id)).toEqual([1]);

      const privateMine = await postService.findMyPage(authorA, 0, 10, PostVisibility.PRIVATE);
      expect(privateMine.totalElements).toBe(2);
      expect(privateMine.hasNext).toBe(false);
      expect(privateMine.items.map((item) => item.id)).toEqual([4, 2]);
    });

    it('잘못된 페이징·visibility·미존재 및 탈퇴 회원의 findMyPage 요청을 거절한다 (AC96, AC97)', async () => {
      const authorId = await saveMember('myerr@example.com', '내글오류회원');

      await expect(postService.findMyPage(authorId, -1, 20)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_PAGINATION,
      });
      await expect(postService.findMyPage(authorId, 0, 101)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_PAGINATION,
      });
      await expect(
        postService.findMyPage(authorId, 0, 10, 'SECRET' as unknown as PostVisibility),
      ).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_VISIBILITY,
      });
      await expect(postService.findMyPage(999, 0, 10)).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });

      const member = await memberRepository.findById(authorId);
      if (member === null) {
        throw new Error('member must exist');
      }
      member.withdraw(new Date(baseTimeMs + 5_000));
      await memberRepository.save(member);

      await expect(postService.findMyPage(authorId, 0, 10)).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
    });
  });

  describe('update (게시글 수정)', () => {
    it('작성자 본인이 수정하면 제목·본문·updatedAt을 갱신하고 상세 결과를 반환한다 (R30, R32, AC56)', async () => {
      const authorId = await saveMember('editor@example.com', '수정회원');
      const created = await postService.create(authorId, '원래 제목', '원래 본문');

      nowMs = baseTimeMs + 60_000;
      const updated = await postService.update(
        authorId,
        created.id,
        '  변경된 제목  ',
        '변경된 본문',
      );

      expect(updated).toEqual({
        id: created.id,
        authorId,
        authorNickname: '수정회원',
        title: '변경된 제목',
        content: '변경된 본문',
        visibility: PostVisibility.PUBLIC,
        createdAt: new Date(baseTimeMs),
        updatedAt: new Date(baseTimeMs + 60_000),
      });

      nowMs = baseTimeMs + 120_000;
      const turnedPrivate = await postService.update(
        authorId,
        created.id,
        '비공개 전환 제목',
        '비공개 전환 본문',
        PostVisibility.PRIVATE,
      );
      expect(turnedPrivate.visibility).toBe(PostVisibility.PRIVATE);
      expect(turnedPrivate.updatedAt).toEqual(new Date(baseTimeMs + 120_000));

      nowMs = baseTimeMs + 180_000;
      const preservedPrivate = await postService.update(
        authorId,
        created.id,
        '유지 수정 제목',
        '유지 수정 본문',
      );
      expect(preservedPrivate.visibility).toBe(PostVisibility.PRIVATE);
    });

    it('작성자가 아닌 타인의 수정 요청을 POST_FORBIDDEN으로 거절하고 게시글을 변경하지 않는다 (R30, AC57)', async () => {
      const ownerId = await saveMember('owner@example.com', '소유자1');
      const otherId = await saveMember('other@example.com', '타인회원2');
      const created = await postService.create(ownerId, '소유자 제목', '소유자 본문');

      await expect(
        postService.update(otherId, created.id, '탈취 제목', '탈취 본문'),
      ).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_FORBIDDEN,
      });

      const unchanged = await postService.findById(created.id);
      expect(unchanged.title).toBe('소유자 제목');
      expect(unchanged.content).toBe('소유자 본문');
    });

    it('미존재 게시글은 POST_NOT_FOUND, 잘못된 식별자는 INVALID_POST_ID, 정책 위반은 400 오류로 거절한다 (AC58, AC59)', async () => {
      const ownerId = await saveMember('err@example.com', '오류회원');
      const created = await postService.create(ownerId, '제목', '본문');

      await expect(postService.update(ownerId, 0, '새 제목', '새 본문')).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_ID,
      });
      await expect(postService.update(ownerId, 999, '새 제목', '새 본문')).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
      await expect(postService.update(ownerId, created.id, '', '새 본문')).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_TITLE,
      });
      await expect(postService.update(ownerId, created.id, '새 제목', '')).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_CONTENT,
      });
      await expect(
        postService.update(
          ownerId,
          created.id,
          '새 제목',
          '새 본문',
          'SECRET' as unknown as PostVisibility,
        ),
      ).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_VISIBILITY,
      });
    });
  });

  describe('delete (게시글 하드 삭제)', () => {
    it('작성자 본인이 삭제하면 게시글을 영구 삭제하고 이후 조회 시 POST_NOT_FOUND를 반환한다 (R30, R32, AC60)', async () => {
      const ownerId = await saveMember('deleter@example.com', '삭제회원');
      const created = await postService.create(ownerId, '삭제할 글', '본문');

      await postService.delete(ownerId, created.id);

      await expect(postService.findById(created.id)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
    });

    it('타인의 삭제 요청은 POST_FORBIDDEN, 미존재는 POST_NOT_FOUND, 잘못된 식별자는 INVALID_POST_ID로 거절한다 (AC61)', async () => {
      const ownerId = await saveMember('own@example.com', '주인회원');
      const otherId = await saveMember('stranger@example.com', '외부회원');
      const created = await postService.create(ownerId, '보호할 글', '본문');

      await expect(postService.delete(otherId, created.id)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_FORBIDDEN,
      });
      expect((await postService.findById(created.id)).id).toBe(created.id);

      await expect(postService.delete(ownerId, 999)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
      await expect(postService.delete(ownerId, 0)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_ID,
      });
    });

    it('게시글 삭제 시 트랜잭션 안에서 PostDeletedEvent를 발행해 소속 댓글을 함께 삭제한다 (R39)', async () => {
      const commentRepository = new InMemoryCommentRepository();
      const transactionManager = new NoopTransactionManager();
      const runInTransactionSpy = vi.spyOn(transactionManager, 'runInTransaction');
      const eventListener = new CommentDeletionEventListener(commentRepository);
      const publishSpy = vi.spyOn(eventListener, 'publish');

      const serviceWithEvents = new PostService(
        postRepository,
        memberRepository,
        () => new Date(nowMs),
        transactionManager,
        eventListener,
      );

      const ownerId = await saveMember('cascade@example.com', '연쇄주인');
      const otherId = await saveMember('other@example.com', '타인회원');
      const post1 = await serviceWithEvents.create(ownerId, '삭제할 글', '본문');
      const post2 = await serviceWithEvents.create(ownerId, '유지할 글', '본문');

      await commentRepository.save(
        Comment.create(post1.id, ownerId, CommentContent.create('삭제될 댓글'), new Date(nowMs)),
      );
      await commentRepository.save(
        Comment.create(post2.id, otherId, CommentContent.create('유지될 댓글'), new Date(nowMs)),
      );

      await expect(serviceWithEvents.delete(otherId, post1.id)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_FORBIDDEN,
      });
      expect(publishSpy).not.toHaveBeenCalled();

      await serviceWithEvents.delete(ownerId, post1.id);

      expect(runInTransactionSpy).toHaveBeenCalledTimes(1);
      expect(publishSpy).toHaveBeenCalledWith({ postId: post1.id });
      expect(
        (await commentRepository.findRootPageByPostId(post1.id, { page: 0, size: 10 }))
          .totalElements,
      ).toBe(0);
      expect(
        (await commentRepository.findRootPageByPostId(post2.id, { page: 0, size: 10 }))
          .totalElements,
      ).toBe(1);
    });
  });

  describe('PostResult 변환 가드', () => {
    it('영속화되지 않은 게시글(id === null)은 결과 객체로 변환할 수 없다', () => {
      const unsaved = Post.create(
        1,
        PostTitle.create('미저장'),
        PostContent.create('본문'),
        new Date(baseTimeMs),
      );

      expect(() => toPostDetailResult(unsaved, '닉네임')).toThrow(
        '영속화되지 않은 게시글은 결과로 변환할 수 없습니다.',
      );
      expect(() => toPostSummaryResult(unsaved, '닉네임')).toThrow(
        '영속화되지 않은 게시글은 결과로 변환할 수 없습니다.',
      );
    });
  });
});
