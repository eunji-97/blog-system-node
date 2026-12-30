import { Comment } from '../domain/Comment.js';
import {
  type CommentPageQuery,
  type CommentRepository,
  type CommentRepositoryPage,
} from '../domain/CommentRepository.js';

function cloneComment(id: number, comment: Comment): Comment {
  return Comment.reconstitute(
    id,
    comment.postId,
    comment.authorId,
    comment.content,
    comment.createdAt,
    comment.updatedAt,
    comment.parentId,
  );
}

function compareByCreatedAtAsc(first: Comment, second: Comment): number {
  const timeDiff = first.createdAt.getTime() - second.createdAt.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }
  return (first.id ?? 0) - (second.id ?? 0);
}

export class InMemoryCommentRepository implements CommentRepository {
  private readonly store = new Map<number, Comment>();
  private nextId = 1;

  public save(comment: Comment): Promise<Comment> {
    const assignedId = comment.id ?? this.nextId++;
    const stored = cloneComment(assignedId, comment);
    this.store.set(assignedId, stored);
    return Promise.resolve(cloneComment(assignedId, stored));
  }

  public findById(id: number): Promise<Comment | null> {
    const found = this.store.get(id);
    if (found?.id === null || found === undefined) {
      return Promise.resolve(null);
    }
    return Promise.resolve(cloneComment(found.id, found));
  }

  public findRootPageByPostId(
    postId: number,
    query: CommentPageQuery,
  ): Promise<CommentRepositoryPage> {
    const filtered = Array.from(this.store.values())
      .filter((comment) => comment.postId === postId && comment.isRoot())
      .sort(compareByCreatedAtAsc);

    const start = query.page * query.size;
    const items = filtered
      .slice(start, start + query.size)
      .map((comment) => cloneComment(comment.id ?? 0, comment));

    return Promise.resolve({
      items,
      totalElements: filtered.length,
    });
  }

  public findRepliesByParentIds(parentIds: readonly number[]): Promise<readonly Comment[]> {
    if (parentIds.length === 0) {
      return Promise.resolve([]);
    }

    const parentIdSet = new Set(parentIds);
    const replies = Array.from(this.store.values())
      .filter((comment) => comment.parentId !== null && parentIdSet.has(comment.parentId))
      .sort(compareByCreatedAtAsc)
      .map((comment) => cloneComment(comment.id ?? 0, comment));

    return Promise.resolve(replies);
  }

  public deleteById(id: number): Promise<boolean> {
    return Promise.resolve(this.store.delete(id));
  }

  public deleteAllByParentId(parentId: number): Promise<number> {
    let deletedCount = 0;
    for (const [id, comment] of this.store.entries()) {
      if (comment.parentId === parentId) {
        this.store.delete(id);
        deletedCount += 1;
      }
    }
    return Promise.resolve(deletedCount);
  }

  public deleteAllByPostId(postId: number): Promise<number> {
    let deletedCount = 0;
    for (const [id, comment] of this.store.entries()) {
      if (comment.postId === postId) {
        this.store.delete(id);
        deletedCount += 1;
      }
    }
    return Promise.resolve(deletedCount);
  }

  public clear(): void {
    this.store.clear();
    this.nextId = 1;
  }
}
