import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toCommentItemResult } from '../../../src/comment/application/CommentResult.js';
import { CommentService } from '../../../src/comment/application/CommentService.js';
import { Comment } from '../../../src/comment/domain/Comment.js';
import { CommentContent } from '../../../src/comment/domain/CommentContent.js';
import { CommentErrorCode } from '../../../src/comment/domain/CommentErrorCode.js';
import { InMemoryCommentRepository } from '../../../src/comment/infrastructure/InMemoryCommentRepository.js';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { InMemoryMemberRepository } from '../../../src/member/infrastructure/InMemoryMemberRepository.js';
import { Post } from '../../../src/post/domain/Post.js';
import { PostContent } from '../../../src/post/domain/PostContent.js';
import { PostErrorCode } from '../../../src/post/domain/PostErrorCode.js';
import { PostTitle } from '../../../src/post/domain/PostTitle.js';
import { PostVisibility } from '../../../src/post/domain/PostVisibility.js';
import { InMemoryPostRepository } from '../../../src/post/infrastructure/InMemoryPostRepository.js';

describe('CommentService', () => {
  const baseTimeMs = Date.parse('2026-12-18T01:00:00.000Z');
  let nowMs: number;
  let commentRepository: InMemoryCommentRepository;
  let postRepository: InMemoryPostRepository;
  let memberRepository: InMemoryMemberRepository;
  let commentService: CommentService;

  beforeEach(() => {
    nowMs = baseTimeMs;
    commentRepository = new InMemoryCommentRepository();
    postRepository = new InMemoryPostRepository();
    memberRepository = new InMemoryMemberRepository();
    commentService = new CommentService(
      commentRepository,
      postRepository,
      memberRepository,
      () => new Date(nowMs),
    );
  });

  async function saveMember(email: string, nickname: string): Promise<number> {
    const saved = await memberRepository.save(
      Member.register(
        Email.create(email),
        PasswordHash.create('$2b$10$commentservicehash'),
        Nickname.create(nickname),
      ),
    );
    if (saved.id === null) {
      throw new Error('saved member id must not be null');
    }
    return saved.id;
  }

  async function savePost(
    authorId: number,
    title: string,
    visibility: PostVisibility = PostVisibility.PUBLIC,
  ): Promise<number> {
    const saved = await postRepository.save(
      Post.create(
        authorId,
        PostTitle.create(title),
        PostContent.create('게시글 본문'),
        new Date(nowMs),
        visibility,
      ),
    );
    if (saved.id === null) {
      throw new Error('saved post id must not be null');
    }
    return saved.id;
  }

  describe('create (댓글 작성)', () => {
    it('존재하는 게시글과 회원이 유효한 본문으로 댓글을 작성하면 결과를 반환한다 (R33–R35, AC63)', async () => {
      const authorId = await saveMember('author@example.com', '댓글작성자');
      const postId = await savePost(authorId, '게시글 제목');

      const created = await commentService.create(authorId, postId, '첫 줄\n둘째 줄');

      expect(created).toEqual({
        id: 1,
        postId,
        authorId,
        authorNickname: '댓글작성자',
        content: '첫 줄\n둘째 줄',
        createdAt: new Date(baseTimeMs),
        updatedAt: new Date(baseTimeMs),
      });
    });

    it('기본 시계(clock 미주입)로도 댓글 작성 시각을 생성한다', async () => {
      const authorId = await saveMember('clock@example.com', '시계회원');
      const postId = await savePost(authorId, '게시글');
      const serviceWithDefaultClock = new CommentService(
        commentRepository,
        postRepository,
        memberRepository,
      );

      const beforeMs = Date.now();
      const created = await serviceWithDefaultClock.create(authorId, postId, '기본 시계 댓글');
      const afterMs = Date.now();

      expect(created.createdAt.getTime()).toBeGreaterThanOrEqual(beforeMs);
      expect(created.createdAt.getTime()).toBeLessThanOrEqual(afterMs);
    });

    it('미존재 게시글은 POST_NOT_FOUND, 미존재 회원은 MEMBER_NOT_FOUND, 본문 위반은 INVALID_COMMENT_CONTENT로 거절한다 (AC64, AC66)', async () => {
      const authorId = await saveMember('valid@example.com', '유효회원');
      const postId = await savePost(authorId, '게시글');

      await expect(commentService.create(authorId, 999, '댓글')).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
      await expect(commentService.create(999, postId, '댓글')).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
      await expect(commentService.create(authorId, postId, '   \n ')).rejects.toMatchObject({
        errorCode: CommentErrorCode.INVALID_COMMENT_CONTENT,
      });
    });

    it('PRIVATE 게시글에는 작성자 본인만 댓글을 작성할 수 있고 타인은 POST_NOT_FOUND로 은닉한다 (R50, AC101, AC102)', async () => {
      const ownerId = await saveMember('privowner@example.com', '비공개주인');
      const otherId = await saveMember('privother@example.com', '타인댓글러');
      const privatePostId = await savePost(ownerId, '비공개 글', PostVisibility.PRIVATE);

      const ownerComment = await commentService.create(ownerId, privatePostId, '본인 메모 댓글');
      expect(ownerComment.postId).toBe(privatePostId);
      expect(ownerComment.authorNickname).toBe('비공개주인');

      await expect(
        commentService.create(otherId, privatePostId, '타인 댓글 시도'),
      ).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
    });
  });

  describe('findPageByPostId (게시글별 댓글 작성순 페이징 조회)', () => {
    it('기본·지정 페이징으로 작성순(ASC) 댓글 목록을 반환하고 작성자 닉네임을 일괄 조회한다 (R37, AC67, AC68)', async () => {
      const authorA = await saveMember('a@example.com', '작성자에이');
      const authorB = await saveMember('b@example.com', '작성자비');
      const postId = await savePost(authorA, '게시글1');

      const findAllByIdsSpy = vi.spyOn(memberRepository, 'findAllByIds');

      const empty = await commentService.findPageByPostId(postId);
      expect(empty).toEqual({
        items: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
        hasNext: false,
      });
      expect(findAllByIdsSpy).not.toHaveBeenCalled();

      await commentService.create(authorA, postId, '첫째 댓글');
      nowMs = baseTimeMs + 1000;
      await commentService.create(authorB, postId, '둘째 댓글');
      nowMs = baseTimeMs + 2000;
      await commentService.create(authorA, postId, '셋째 댓글');

      const page0 = await commentService.findPageByPostId(postId, 0, 2);
      expect(page0.page).toBe(0);
      expect(page0.size).toBe(2);
      expect(page0.totalElements).toBe(3);
      expect(page0.totalPages).toBe(2);
      expect(page0.hasNext).toBe(true);
      expect(
        page0.items.map((item) => ({ id: item.id, authorNickname: item.authorNickname })),
      ).toEqual([
        { id: 1, authorNickname: '작성자에이' },
        { id: 2, authorNickname: '작성자비' },
      ]);

      const page1 = await commentService.findPageByPostId(postId, 1, 2);
      expect(page1.hasNext).toBe(false);
      expect(page1.items.map((item) => item.id)).toEqual([3]);

      const defaultPage = await commentService.findPageByPostId(postId);
      expect(defaultPage.items).toHaveLength(3);
      expect(defaultPage.hasNext).toBe(false);
      expect(findAllByIdsSpy).toHaveBeenLastCalledWith([authorA, authorB]);

      const maxBoundary = await commentService.findPageByPostId(postId, 0, 100);
      expect(maxBoundary.size).toBe(100);
      expect(maxBoundary.hasNext).toBe(false);

      const minBoundary = await commentService.findPageByPostId(postId, 0, 1);
      expect(minBoundary.totalPages).toBe(3);
      expect(minBoundary.hasNext).toBe(true);
    });

    it('미존재 게시글은 POST_NOT_FOUND, 잘못된 postId는 INVALID_POST_ID로 거절하고 탈퇴·미존재 댓글 작성자는 탈퇴한 회원으로 표시한다 (AC69, AC70, AC87)', async () => {
      await expect(commentService.findPageByPostId(999)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
      await expect(commentService.findPageByPostId(0)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_ID,
      });
      await expect(commentService.findPageByPostId(1.5)).rejects.toMatchObject({
        errorCode: PostErrorCode.INVALID_POST_ID,
      });

      const ownerId = await saveMember('owner@example.com', '주인회원');
      const leavingId = await saveMember('leaving@example.com', '탈퇴댓글러');
      const postId = await savePost(ownerId, '게시글');
      const commentByLeaving = await commentService.create(leavingId, postId, '탈퇴 전 댓글');
      const leavingMember = await memberRepository.findById(leavingId);
      if (leavingMember === null) {
        throw new Error('leavingMember must exist');
      }
      leavingMember.withdraw(new Date(baseTimeMs + 10_000));
      await memberRepository.save(leavingMember);

      await commentRepository.save(
        Comment.create(
          postId,
          777,
          CommentContent.create('고아 댓글'),
          new Date(baseTimeMs + 20_000),
        ),
      );

      const page = await commentService.findPageByPostId(postId);
      expect(page.items.map((item) => item.authorNickname)).toEqual(['탈퇴한 회원', '탈퇴한 회원']);

      // 탈퇴 회원의 잔여 토큰으로 댓글 작성·수정·삭제 요청 시 MEMBER_NOT_FOUND로 차단 (AC85)
      await expect(commentService.create(leavingId, postId, '새 댓글')).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
      await expect(
        commentService.update(leavingId, commentByLeaving.id, '수정 시도'),
      ).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
      await expect(commentService.delete(leavingId, commentByLeaving.id)).rejects.toMatchObject({
        errorCode: MemberErrorCode.MEMBER_NOT_FOUND,
      });
    });

    it('PRIVATE 게시글의 댓글 목록은 활성 작성자 본인만 조회할 수 있고 비회원·타인·탈퇴 작성자는 POST_NOT_FOUND로 은닉한다 (R50, AC100–AC102)', async () => {
      const ownerId = await saveMember('privlistowner@example.com', '비공개목록주인');
      const otherId = await saveMember('privlistother@example.com', '비공개목록타인');
      const privatePostId = await savePost(ownerId, '비공개 게시글', PostVisibility.PRIVATE);
      await commentService.create(ownerId, privatePostId, '비공개 본인 댓글');

      const ownerPage = await commentService.findPageByPostId(privatePostId, 0, 10, ownerId);
      expect(ownerPage.totalElements).toBe(1);
      expect(ownerPage.items[0]?.content).toBe('비공개 본인 댓글');

      await expect(commentService.findPageByPostId(privatePostId)).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
      await expect(
        commentService.findPageByPostId(privatePostId, 0, 10, otherId),
      ).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });

      const owner = await memberRepository.findById(ownerId);
      if (owner === null) {
        throw new Error('owner must exist');
      }
      owner.withdraw(new Date(baseTimeMs + 5_000));
      await memberRepository.save(owner);

      await expect(
        commentService.findPageByPostId(privatePostId, 0, 10, ownerId),
      ).rejects.toMatchObject({
        errorCode: PostErrorCode.POST_NOT_FOUND,
      });
    });

    it.each([
      { label: 'page 음수', page: -1, size: 20 },
      { label: 'page 소수', page: 0.5, size: 20 },
      { label: 'size 0', page: 0, size: 0 },
      { label: 'size 101 초과', page: 0, size: 101 },
      { label: 'size 소수', page: 0, size: 2.5 },
    ])(
      '유효하지 않은 페이징 파라미터($label)를 INVALID_PAGINATION으로 거절한다 (AC70)',
      async ({ page, size }) => {
        const authorId = await saveMember('p@example.com', '페이징회원');
        const postId = await savePost(authorId, '게시글');
        await expect(commentService.findPageByPostId(postId, page, size)).rejects.toMatchObject({
          errorCode: CommentErrorCode.INVALID_PAGINATION,
        });
      },
    );
  });

  describe('update (댓글 수정)', () => {
    it('댓글 작성자 본인이 수정하면 본문과 updatedAt을 갱신한다 (R36, R38, AC71)', async () => {
      const authorId = await saveMember('editor@example.com', '수정작성자');
      const postId = await savePost(authorId, '게시글');
      const created = await commentService.create(authorId, postId, '원래 댓글');

      nowMs = baseTimeMs + 60_000;
      const updated = await commentService.update(authorId, created.id, '수정된 댓글');

      expect(updated).toEqual({
        id: created.id,
        postId,
        authorId,
        authorNickname: '수정작성자',
        content: '수정된 댓글',
        createdAt: new Date(baseTimeMs),
        updatedAt: new Date(baseTimeMs + 60_000),
      });
    });

    it('타인(게시글 작성자 포함)의 댓글 수정 요청은 COMMENT_FORBIDDEN으로 거절한다 (R36, AC72)', async () => {
      const postOwnerId = await saveMember('postowner@example.com', '게시글주인');
      const commenterId = await saveMember('commenter@example.com', '댓글주인');
      const postId = await savePost(postOwnerId, '게시글');
      const created = await commentService.create(commenterId, postId, '댓글 원문');

      await expect(
        commentService.update(postOwnerId, created.id, '게시글 주인이 수정 시도'),
      ).rejects.toMatchObject({
        errorCode: CommentErrorCode.COMMENT_FORBIDDEN,
      });

      expect((await commentRepository.findById(created.id))?.content.value).toBe('댓글 원문');
    });

    it('잘못된 식별자·본문 위반·미존재 댓글을 각각 400·404로 거절한다 (AC73)', async () => {
      const authorId = await saveMember('err@example.com', '오류회원');
      const postId = await savePost(authorId, '게시글');
      const created = await commentService.create(authorId, postId, '댓글');

      await expect(commentService.update(authorId, 0, '수정')).rejects.toMatchObject({
        errorCode: CommentErrorCode.INVALID_COMMENT_ID,
      });
      await expect(commentService.update(authorId, 1.5, '수정')).rejects.toMatchObject({
        errorCode: CommentErrorCode.INVALID_COMMENT_ID,
      });
      await expect(commentService.update(authorId, created.id, '   ')).rejects.toMatchObject({
        errorCode: CommentErrorCode.INVALID_COMMENT_CONTENT,
      });
      await expect(commentService.update(authorId, 999, '수정')).rejects.toMatchObject({
        errorCode: CommentErrorCode.COMMENT_NOT_FOUND,
      });
    });
  });

  describe('delete (댓글 하드 삭제)', () => {
    it('댓글 작성자 본인이 삭제하면 영구 삭제된다 (R36, R38, AC74)', async () => {
      const authorId = await saveMember('del@example.com', '삭제회원');
      const postId = await savePost(authorId, '게시글');
      const created = await commentService.create(authorId, postId, '삭제할 댓글');

      await commentService.delete(authorId, created.id);
      expect(await commentRepository.findById(created.id)).toBeNull();
    });

    it('타인(게시글 작성자 포함)은 COMMENT_FORBIDDEN, 미존재는 COMMENT_NOT_FOUND, 잘못된 ID는 INVALID_COMMENT_ID로 거절한다 (AC75)', async () => {
      const postOwnerId = await saveMember('po@example.com', '글주인');
      const commenterId = await saveMember('co@example.com', '댓주인');
      const postId = await savePost(postOwnerId, '게시글');
      const created = await commentService.create(commenterId, postId, '보호 댓글');

      await expect(commentService.delete(postOwnerId, created.id)).rejects.toMatchObject({
        errorCode: CommentErrorCode.COMMENT_FORBIDDEN,
      });
      expect(await commentRepository.findById(created.id)).not.toBeNull();

      await expect(commentService.delete(commenterId, 999)).rejects.toMatchObject({
        errorCode: CommentErrorCode.COMMENT_NOT_FOUND,
      });
      await expect(commentService.delete(commenterId, 0)).rejects.toMatchObject({
        errorCode: CommentErrorCode.INVALID_COMMENT_ID,
      });
    });
  });

  describe('CommentResult 변환 가드', () => {
    it('영속화되지 않은 댓글(id === null)은 결과로 변환할 수 없다', () => {
      const unsaved = Comment.create(1, 1, CommentContent.create('미저장'), new Date(baseTimeMs));
      expect(() => toCommentItemResult(unsaved, '닉네임')).toThrow(
        '영속화되지 않은 댓글은 결과로 변환할 수 없습니다.',
      );
    });
  });
});
