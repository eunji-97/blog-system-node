import { PostDomainException } from '../../post/domain/PostDomainException.js';
import { PostErrorCode } from '../../post/domain/PostErrorCode.js';
import { type CommentContent } from './CommentContent.js';
import { CommentDomainException } from './CommentDomainException.js';
import { CommentErrorCode } from './CommentErrorCode.js';

export interface CommentSerializedView {
  readonly id: number | null;
  readonly postId: number;
  readonly parentId: number | null;
  readonly authorId: number;
  readonly content: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

function validateCommentId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new CommentDomainException(CommentErrorCode.INVALID_COMMENT_ID);
  }
}

function validateParentId(parentId: number | null, commentId: number | null): void {
  if (parentId === null) {
    return;
  }
  if (!Number.isSafeInteger(parentId) || parentId <= 0 || parentId === commentId) {
    throw new CommentDomainException(CommentErrorCode.INVALID_COMMENT_ID);
  }
}

function validatePostId(postId: number): void {
  if (!Number.isSafeInteger(postId) || postId <= 0) {
    throw new PostDomainException(PostErrorCode.INVALID_POST_ID);
  }
}

function validateAuthorId(authorId: number): void {
  if (!Number.isSafeInteger(authorId) || authorId <= 0) {
    throw new PostDomainException(PostErrorCode.INVALID_AUTHOR_ID);
  }
}

function validateTimestamps(createdAt: Date, updatedAt: Date): void {
  const createdMs = createdAt.getTime();
  const updatedMs = updatedAt.getTime();
  if (Number.isNaN(createdMs) || Number.isNaN(updatedMs) || updatedMs < createdMs) {
    throw new Error('수정 시각은 생성 시각과 같거나 이후여야 합니다.');
  }
}

export class Comment {
  public readonly id: number | null;
  public readonly postId: number;
  public readonly parentId: number | null;
  public readonly authorId: number;
  private _content: CommentContent;
  public readonly createdAt: Date;
  private _updatedAt: Date;

  private constructor(
    id: number | null,
    postId: number,
    parentId: number | null,
    authorId: number,
    content: CommentContent,
    createdAt: Date,
    updatedAt: Date,
  ) {
    this.id = id;
    this.postId = postId;
    this.parentId = parentId;
    this.authorId = authorId;
    this._content = content;
    this.createdAt = new Date(createdAt.getTime());
    this._updatedAt = new Date(updatedAt.getTime());
  }

  public get content(): CommentContent {
    return this._content;
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }

  public static create(
    postId: number,
    authorId: number,
    content: CommentContent,
    now: Date,
    parentId: number | null = null,
  ): Comment {
    validatePostId(postId);
    validateAuthorId(authorId);
    validateParentId(parentId, null);
    validateTimestamps(now, now);
    return new Comment(null, postId, parentId, authorId, content, now, now);
  }

  public static reconstitute(
    id: number,
    postId: number,
    authorId: number,
    content: CommentContent,
    createdAt: Date,
    updatedAt: Date,
    parentId: number | null = null,
  ): Comment {
    validateCommentId(id);
    validatePostId(postId);
    validateAuthorId(authorId);
    validateParentId(parentId, id);
    validateTimestamps(createdAt, updatedAt);
    return new Comment(id, postId, parentId, authorId, content, createdAt, updatedAt);
  }

  public update(newContent: CommentContent, updatedAt: Date): void {
    validateTimestamps(this.createdAt, updatedAt);
    this._content = newContent;
    this._updatedAt = new Date(updatedAt.getTime());
  }

  public isOwnedBy(actorMemberId: number): boolean {
    return this.authorId === actorMemberId;
  }

  public isRoot(): boolean {
    return this.parentId === null;
  }

  public isReply(): boolean {
    return this.parentId !== null;
  }

  public canHaveReply(): boolean {
    return this.isRoot();
  }

  public belongsToPost(postId: number): boolean {
    return this.postId === postId;
  }

  public toString(): string {
    return `Comment(id=${String(this.id)}, postId=${String(this.postId)}, parentId=${String(this.parentId)}, authorId=${String(this.authorId)}, createdAt=${this.createdAt.toISOString()}, updatedAt=${this._updatedAt.toISOString()})`;
  }

  public toJSON(): CommentSerializedView {
    return {
      id: this.id,
      postId: this.postId,
      parentId: this.parentId,
      authorId: this.authorId,
      content: this._content.value,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this._updatedAt.toISOString(),
    };
  }
}
