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
  findPageByPostId(postId: number, query: CommentPageQuery): Promise<CommentRepositoryPage>;
  deleteById(id: number): Promise<boolean>;
  deleteAllByPostId(postId: number): Promise<number>;
}
