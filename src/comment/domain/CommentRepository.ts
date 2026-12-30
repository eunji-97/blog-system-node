import { type Comment } from './Comment.js';

export interface CommentPageQuery {
  readonly page: number;
  readonly size: number;
}

export interface CommentRepositoryPage {
  readonly items: readonly Comment[];
  readonly totalElements: number;
}

export interface CommentRepository {
  save(comment: Comment): Promise<Comment>;
  findById(id: number): Promise<Comment | null>;
  findRootPageByPostId(postId: number, query: CommentPageQuery): Promise<CommentRepositoryPage>;
  findRepliesByParentIds(parentIds: readonly number[]): Promise<readonly Comment[]>;
  deleteById(id: number): Promise<boolean>;
  deleteAllByParentId(parentId: number): Promise<number>;
  deleteAllByPostId(postId: number): Promise<number>;
}
