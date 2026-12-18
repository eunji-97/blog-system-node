import { type PostContent } from './PostContent.js';
import { PostDomainException } from './PostDomainException.js';
import { PostErrorCode } from './PostErrorCode.js';
import { type PostTitle } from './PostTitle.js';

export interface PostSerializedView {
  readonly id: number | null;
  readonly authorId: number;
  readonly title: string;
  readonly content: string;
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
  public readonly createdAt: Date;
  private _updatedAt: Date;

  private constructor(
    id: number | null,
    authorId: number,
    title: PostTitle,
    content: PostContent,
    createdAt: Date,
    updatedAt: Date,
  ) {
    this.id = id;
    this.authorId = authorId;
    this._title = title;
    this._content = content;
    this.createdAt = new Date(createdAt.getTime());
    this._updatedAt = new Date(updatedAt.getTime());
  }

  public get title(): PostTitle {
    return this._title;
  }

  public get content(): PostContent {
    return this._content;
  }

  public get updatedAt(): Date {
    return this._updatedAt;
  }

  public static create(authorId: number, title: PostTitle, content: PostContent, now: Date): Post {
    validateAuthorId(authorId);
    validateTimestamps(now, now);
    return new Post(null, authorId, title, content, now, now);
  }

  public static reconstitute(
    id: number,
    authorId: number,
    title: PostTitle,
    content: PostContent,
    createdAt: Date,
    updatedAt: Date,
  ): Post {
    validatePostId(id);
    validateAuthorId(authorId);
    validateTimestamps(createdAt, updatedAt);
    return new Post(id, authorId, title, content, createdAt, updatedAt);
  }

  public update(newTitle: PostTitle, newContent: PostContent, updatedAt: Date): void {
    validateTimestamps(this.createdAt, updatedAt);
    this._title = newTitle;
    this._content = newContent;
    this._updatedAt = new Date(updatedAt.getTime());
  }

  public isOwnedBy(actorMemberId: number): boolean {
    return this.authorId === actorMemberId;
  }

  public toString(): string {
    return `Post(id=${String(this.id)}, authorId=${String(this.authorId)}, title=${this._title.value}, createdAt=${this.createdAt.toISOString()}, updatedAt=${this._updatedAt.toISOString()})`;
  }

  public toJSON(): PostSerializedView {
    return {
      id: this.id,
      authorId: this.authorId,
      title: this._title.value,
      content: this._content.value,
      createdAt: this.createdAt.toISOString(),
      updatedAt: this._updatedAt.toISOString(),
    };
  }
}
