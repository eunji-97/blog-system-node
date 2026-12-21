import { type PostContent } from './PostContent.js';
import { PostDomainException } from './PostDomainException.js';
import { PostErrorCode } from './PostErrorCode.js';
import { type PostTitle } from './PostTitle.js';
import { DEFAULT_POST_VISIBILITY, parsePostVisibility, PostVisibility } from './PostVisibility.js';

export interface PostSerializedView {
  readonly id: number | null;
  readonly authorId: number;
  readonly title: string;
  readonly content: string;
  readonly visibility: PostVisibility;
  readonly createdAt: string;
  readonly updatedAt: string;
}

function validateAuthorId(authorId: number): void {
  if (!Number.isSafeInteger(authorId) || authorId <= 0) {
    throw new PostDomainException(PostErrorCode.INVALID_AUTHOR_ID);
  }
}

function validatePostId(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) {
    throw new PostDomainException(PostErrorCode.INVALID_POST_ID);
  }
}

function validateTimestamps(createdAt: Date, updatedAt: Date): void {
  const createdMs = createdAt.getTime();
  const updatedMs = updatedAt.getTime();
  if (Number.isNaN(createdMs) || Number.isNaN(updatedMs) || updatedMs < createdMs) {
    throw new Error('수정 시각은 생성 시각과 같거나 이후여야 합니다.');
  }
}

export class Post {
  public readonly id: number | null;
  public readonly authorId: number;
  private _title: PostTitle;
  private _content: PostContent;
  private _visibility: PostVisibility;
  public readonly createdAt: Date;
  private _updatedAt: Date;

  private constructor(
    id: number | null,
    authorId: number,
    title: PostTitle,
    content: PostContent,
    visibility: PostVisibility,
    createdAt: Date,
    updatedAt: Date,
  ) {
    this.id = id;
    this.authorId = authorId;
    this._title = title;
    this._content = content;
    this._visibility = visibility;
    this.createdAt = new Date(createdAt.getTime());
    this._updatedAt = new Date(updatedAt.getTime());
  }

  public get title(): PostTitle {
    return this._title;
  }

  public get content(): PostContent {
    return this._content;
  }

  public get visibility(): PostVisibility {
    return this._visibility;
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }

  public static create(
    authorId: number,
    title: PostTitle,
    content: PostContent,
    now: Date,
    visibility: PostVisibility = DEFAULT_POST_VISIBILITY,
  ): Post {
    validateAuthorId(authorId);
    const validatedVisibility = parsePostVisibility(visibility);
    validateTimestamps(now, now);
    return new Post(null, authorId, title, content, validatedVisibility, now, now);
  }

  public static reconstitute(
    id: number,
    authorId: number,
    title: PostTitle,
    content: PostContent,
    createdAt: Date,
    updatedAt: Date,
    visibility: PostVisibility = DEFAULT_POST_VISIBILITY,
  ): Post {
    validatePostId(id);
    validateAuthorId(authorId);
    const validatedVisibility = parsePostVisibility(visibility);
    validateTimestamps(createdAt, updatedAt);
    return new Post(id, authorId, title, content, validatedVisibility, createdAt, updatedAt);
  }

  public update(
    newTitle: PostTitle,
    newContent: PostContent,
    updatedAt: Date,
    newVisibility?: PostVisibility,
  ): void {
    const nextVisibility =
      newVisibility === undefined ? this._visibility : parsePostVisibility(newVisibility);
    validateTimestamps(this.createdAt, updatedAt);
    this._title = newTitle;
    this._content = newContent;
    this._visibility = nextVisibility;
    this._updatedAt = new Date(updatedAt.getTime());
  }

  public isOwnedBy(actorMemberId: number): boolean {
    return this.authorId === actorMemberId;
  }

  public isPublic(): boolean {
    return this._visibility === PostVisibility.PUBLIC;
  }

  public isPrivate(): boolean {
    return this._visibility === PostVisibility.PRIVATE;
  }

  public isVisibleTo(viewerMemberId?: number): boolean {
    if (this.isPublic()) {
      return true;
    }
    return viewerMemberId !== undefined && this.isOwnedBy(viewerMemberId);
  }

  public toString(): string {
    return `Post(id=${String(this.id)}, authorId=${String(this.authorId)}, title=${this._title.value}, visibility=${this._visibility}, createdAt=${this.createdAt.toISOString()}, updatedAt=${this._updatedAt.toISOString()})`;
  }

  public toJSON(): PostSerializedView {
    return {
      id: this.id,
      authorId: this.authorId,
      title: this._title.value,
      content: this._content.value,
      visibility: this._visibility,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this._updatedAt.toISOString(),
    };
  }
}
