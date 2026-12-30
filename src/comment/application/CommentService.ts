import { MemberDomainException } from '../../member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../member/domain/MemberErrorCode.js';
import { type MemberRepository } from '../../member/domain/MemberRepository.js';
import { WITHDRAWN_MEMBER_NICKNAME } from '../../member/domain/MemberStatus.js';
import { type Post } from '../../post/domain/Post.js';
import { PostDomainException } from '../../post/domain/PostDomainException.js';
import { PostErrorCode } from '../../post/domain/PostErrorCode.js';
import { type PostRepository } from '../../post/domain/PostRepository.js';
import { Comment } from '../domain/Comment.js';
import { CommentContent } from '../domain/CommentContent.js';
import { CommentDomainException } from '../domain/CommentDomainException.js';
import { CommentErrorCode } from '../domain/CommentErrorCode.js';
import { type CommentRepository } from '../domain/CommentRepository.js';
import {
  type CommentItemResult,
  type CommentPageResult,
  toCommentItemResult,
} from './CommentResult.js';

export type CommentClock = () => Date;

function validatePostId(postId: number): void {
  if (!Number.isSafeInteger(postId) || postId <= 0) {
    throw new PostDomainException(PostErrorCode.INVALID_POST_ID);
  }
}

function validateCommentId(commentId: number): void {
  if (!Number.isSafeInteger(commentId) || commentId <= 0) {
    throw new CommentDomainException(CommentErrorCode.INVALID_COMMENT_ID);
  }
}

function validatePagination(page: number, size: number): void {
  const invalidPage = !Number.isSafeInteger(page) || page < CommentService.MIN_PAGE;
  const invalidSize =
    !Number.isSafeInteger(size) || size < CommentService.MIN_SIZE || size > CommentService.MAX_SIZE;
  if (invalidPage || invalidSize) {
    throw new CommentDomainException(CommentErrorCode.INVALID_PAGINATION);
  }
}

export class CommentService {
  public static readonly DEFAULT_PAGE = 0;
  public static readonly MIN_PAGE = 0;
  public static readonly DEFAULT_SIZE = 20;
  public static readonly MIN_SIZE = 1;
  public static readonly MAX_SIZE = 100;

  private readonly commentRepository: CommentRepository;
  private readonly postRepository: PostRepository;
  private readonly memberRepository: MemberRepository;
  private readonly clock: CommentClock;

  public constructor(
    commentRepository: CommentRepository,
    postRepository: PostRepository,
    memberRepository: MemberRepository,
    clock: CommentClock = () => new Date(),
  ) {
    this.commentRepository = commentRepository;
    this.postRepository = postRepository;
    this.memberRepository = memberRepository;
    this.clock = clock;
  }

  public async create(
    authorId: number,
    postId: number,
    rawContent: string,
  ): Promise<CommentItemResult> {
    const content = CommentContent.create(rawContent);
    const newComment = Comment.create(postId, authorId, content, this.clock());
    const post = await this.requirePost(postId);
    if (!post.isVisibleTo(authorId)) {
      throw new PostDomainException(PostErrorCode.POST_NOT_FOUND);
    }
    const authorNickname = await this.requireActiveAuthorNickname(authorId);
    const saved = await this.commentRepository.save(newComment);
    return toCommentItemResult(saved, authorNickname);
  }

  public async findPageByPostId(
    postId: number,
    page: number = CommentService.DEFAULT_PAGE,
    size: number = CommentService.DEFAULT_SIZE,
    viewerMemberId?: number,
  ): Promise<CommentPageResult> {
    validatePostId(postId);
    validatePagination(page, size);
    await this.requireReadablePost(postId, viewerMemberId);

    const repositoryPage = await this.commentRepository.findRootPageByPostId(postId, {
      page,
      size,
    });
    const totalPages = Math.ceil(repositoryPage.totalElements / size);
    const hasNext = page + 1 < totalPages;
    if (repositoryPage.items.length === 0) {
      return {
        items: [],
        page,
        size,
        totalElements: repositoryPage.totalElements,
        totalPages,
        hasNext,
      };
    }

    const authorIds = Array.from(new Set(repositoryPage.items.map((comment) => comment.authorId)));
    const authors = await this.memberRepository.findAllByIds(authorIds);
    const nicknameByAuthorId = new Map<number, string>();
    for (const author of authors) {
      if (author.id !== null) {
        nicknameByAuthorId.set(author.id, author.displayNickname());
      }
    }

    const items = repositoryPage.items.map((comment) => {
      const authorNickname = nicknameByAuthorId.get(comment.authorId) ?? WITHDRAWN_MEMBER_NICKNAME;
      return toCommentItemResult(comment, authorNickname);
    });

    return {
      items,
      page,
      size,
      totalElements: repositoryPage.totalElements,
      totalPages,
      hasNext,
    };
  }

  public async update(
    actorMemberId: number,
    commentId: number,
    rawContent: string,
  ): Promise<CommentItemResult> {
    validateCommentId(commentId);
    const newContent = CommentContent.create(rawContent);
    const authorNickname = await this.requireActiveAuthorNickname(actorMemberId);
    const comment = await this.requireComment(commentId);
    if (!comment.isOwnedBy(actorMemberId)) {
      throw new CommentDomainException(CommentErrorCode.COMMENT_FORBIDDEN);
    }

    comment.update(newContent, this.clock());
    const updated = await this.commentRepository.save(comment);
    return toCommentItemResult(updated, authorNickname);
  }

  public async delete(actorMemberId: number, commentId: number): Promise<void> {
    validateCommentId(commentId);
    await this.requireActiveAuthorNickname(actorMemberId);
    const comment = await this.requireComment(commentId);
    if (!comment.isOwnedBy(actorMemberId)) {
      throw new CommentDomainException(CommentErrorCode.COMMENT_FORBIDDEN);
    }

    await this.commentRepository.deleteById(commentId);
  }

  private async requirePost(postId: number): Promise<Post> {
    const post = await this.postRepository.findById(postId);
    if (post === null) {
      throw new PostDomainException(PostErrorCode.POST_NOT_FOUND);
    }
    return post;
  }

  private async requireReadablePost(postId: number, viewerMemberId?: number): Promise<void> {
    const post = await this.requirePost(postId);
    if (!post.isPrivate()) {
      return;
    }
    if (!post.isVisibleTo(viewerMemberId)) {
      throw new PostDomainException(PostErrorCode.POST_NOT_FOUND);
    }
    const activeAuthor = await this.memberRepository.findActiveById(post.authorId);
    if (activeAuthor === null) {
      throw new PostDomainException(PostErrorCode.POST_NOT_FOUND);
    }
  }

  private async requireComment(commentId: number): Promise<Comment> {
    const comment = await this.commentRepository.findById(commentId);
    if (comment === null) {
      throw new CommentDomainException(CommentErrorCode.COMMENT_NOT_FOUND);
    }
    return comment;
  }

  private async requireActiveAuthorNickname(authorId: number): Promise<string> {
    const member = await this.memberRepository.findActiveById(authorId);
    if (member === null) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_NOT_FOUND);
    }
    return member.displayNickname();
  }
}
