import {
  NoopTransactionManager,
  type TransactionManager,
} from '../../common/application/TransactionManager.js';
import { MemberDomainException } from '../../member/domain/MemberDomainException.js';
import { MemberErrorCode } from '../../member/domain/MemberErrorCode.js';
import { type MemberRepository } from '../../member/domain/MemberRepository.js';
import { WITHDRAWN_MEMBER_NICKNAME } from '../../member/domain/MemberStatus.js';
import { Post } from '../domain/Post.js';
import { PostContent } from '../domain/PostContent.js';
import { PostDomainException } from '../domain/PostDomainException.js';
import { PostErrorCode } from '../domain/PostErrorCode.js';
import { type PostRepository } from '../domain/PostRepository.js';
import { PostTitle } from '../domain/PostTitle.js';
import { parsePostVisibility, type PostVisibility } from '../domain/PostVisibility.js';
import {
  NoopPostDeletedEventPublisher,
  type PostDeletedEventPublisher,
} from './PostDeletedEvent.js';
import {
  type PostDetailResult,
  type PostPageResult,
  toPostDetailResult,
  toPostSummaryResult,
} from './PostResult.js';

export type PostClock = () => Date;

function validatePostId(postId: number): void {
  if (!Number.isSafeInteger(postId) || postId <= 0) {
    throw new PostDomainException(PostErrorCode.INVALID_POST_ID);
  }
}

function validatePagination(page: number, size: number): void {
  const invalidPage = !Number.isSafeInteger(page) || page < PostService.MIN_PAGE;
  const invalidSize =
    !Number.isSafeInteger(size) || size < PostService.MIN_SIZE || size > PostService.MAX_SIZE;
  if (invalidPage || invalidSize) {
    throw new PostDomainException(PostErrorCode.INVALID_PAGINATION);
  }
}

export class PostService {
  public static readonly DEFAULT_PAGE = 0;
  public static readonly MIN_PAGE = 0;
  public static readonly DEFAULT_SIZE = 20;
  public static readonly MIN_SIZE = 1;
  public static readonly MAX_SIZE = 100;

  private readonly postRepository: PostRepository;
  private readonly memberRepository: MemberRepository;
  private readonly clock: PostClock;
  private readonly transactionManager: TransactionManager;
  private readonly postDeletedEventPublisher: PostDeletedEventPublisher;

  public constructor(
    postRepository: PostRepository,
    memberRepository: MemberRepository,
    clock: PostClock = () => new Date(),
    transactionManager: TransactionManager = new NoopTransactionManager(),
    postDeletedEventPublisher: PostDeletedEventPublisher = new NoopPostDeletedEventPublisher(),
  ) {
    this.postRepository = postRepository;
    this.memberRepository = memberRepository;
    this.clock = clock;
    this.transactionManager = transactionManager;
    this.postDeletedEventPublisher = postDeletedEventPublisher;
  }

  public async create(
    authorId: number,
    rawTitle: string,
    rawContent: string,
    visibility?: PostVisibility,
  ): Promise<PostDetailResult> {
    const title = PostTitle.create(rawTitle);
    const content = PostContent.create(rawContent);
    const newPost = Post.create(authorId, title, content, this.clock(), visibility);
    const authorNickname = await this.requireActiveAuthorNickname(authorId);
    const saved = await this.postRepository.save(newPost);
    return toPostDetailResult(saved, authorNickname);
  }

  public async findById(postId: number, viewerMemberId?: number): Promise<PostDetailResult> {
    validatePostId(postId);
    const post = await this.requirePost(postId);
    if (post.isPrivate()) {
      if (!post.isVisibleTo(viewerMemberId)) {
        throw new PostDomainException(PostErrorCode.POST_NOT_FOUND);
      }
      const activeAuthor = await this.memberRepository.findActiveById(post.authorId);
      if (activeAuthor === null) {
        throw new PostDomainException(PostErrorCode.POST_NOT_FOUND);
      }
      return toPostDetailResult(post, activeAuthor.displayNickname());
    }
    const authorNickname = await this.resolveAuthorNickname(post.authorId);
    return toPostDetailResult(post, authorNickname);
  }

  public async findPage(
    page: number = PostService.DEFAULT_PAGE,
    size: number = PostService.DEFAULT_SIZE,
  ): Promise<PostPageResult> {
    validatePagination(page, size);
    const repositoryPage = await this.postRepository.findPublicPage({ page, size });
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

    const authorIds = Array.from(new Set(repositoryPage.items.map((post) => post.authorId)));
    const authors = await this.memberRepository.findAllByIds(authorIds);
    const nicknameByAuthorId = new Map<number, string>();
    for (const author of authors) {
      if (author.id !== null) {
        nicknameByAuthorId.set(author.id, author.displayNickname());
      }
    }

    const items = repositoryPage.items.map((post) => {
      const authorNickname = nicknameByAuthorId.get(post.authorId) ?? WITHDRAWN_MEMBER_NICKNAME;
      return toPostSummaryResult(post, authorNickname);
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

  public async findMyPage(
    authorId: number,
    page: number = PostService.DEFAULT_PAGE,
    size: number = PostService.DEFAULT_SIZE,
    visibility?: PostVisibility,
  ): Promise<PostPageResult> {
    validatePagination(page, size);
    const validatedVisibility =
      visibility === undefined ? undefined : parsePostVisibility(visibility);
    const authorNickname = await this.requireActiveAuthorNickname(authorId);
    const repositoryPage = await this.postRepository.findPageByAuthorId(authorId, {
      page,
      size,
      visibility: validatedVisibility,
    });
    const totalPages = Math.ceil(repositoryPage.totalElements / size);
    const hasNext = page + 1 < totalPages;
    const items = repositoryPage.items.map((post) => toPostSummaryResult(post, authorNickname));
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
    postId: number,
    rawTitle: string,
    rawContent: string,
    visibility?: PostVisibility,
  ): Promise<PostDetailResult> {
    validatePostId(postId);
    const newTitle = PostTitle.create(rawTitle);
    const newContent = PostContent.create(rawContent);
    const validatedVisibility =
      visibility === undefined ? undefined : parsePostVisibility(visibility);
    const authorNickname = await this.requireActiveAuthorNickname(actorMemberId);
    const post = await this.requirePost(postId);
    if (!post.isOwnedBy(actorMemberId)) {
      throw new PostDomainException(PostErrorCode.POST_FORBIDDEN);
    }

    post.update(newTitle, newContent, this.clock(), validatedVisibility);
    const updated = await this.postRepository.save(post);
    return toPostDetailResult(updated, authorNickname);
  }

  public async delete(actorMemberId: number, postId: number): Promise<void> {
    validatePostId(postId);
    await this.requireActiveAuthorNickname(actorMemberId);
    const post = await this.requirePost(postId);
    if (!post.isOwnedBy(actorMemberId)) {
      throw new PostDomainException(PostErrorCode.POST_FORBIDDEN);
    }

    await this.transactionManager.runInTransaction(async () => {
      await this.postRepository.deleteById(postId);
      await this.postDeletedEventPublisher.publish({ postId });
    });
  }

  private async requirePost(postId: number): Promise<Post> {
    const post = await this.postRepository.findById(postId);
    if (post === null) {
      throw new PostDomainException(PostErrorCode.POST_NOT_FOUND);
    }
    return post;
  }

  private async requireActiveAuthorNickname(authorId: number): Promise<string> {
    const member = await this.memberRepository.findActiveById(authorId);
    if (member === null) {
      throw new MemberDomainException(MemberErrorCode.MEMBER_NOT_FOUND);
    }
    return member.displayNickname();
  }

  private async resolveAuthorNickname(authorId: number): Promise<string> {
    const member = await this.memberRepository.findById(authorId);
    return member === null ? WITHDRAWN_MEMBER_NICKNAME : member.displayNickname();
  }
}
