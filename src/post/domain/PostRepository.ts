import { type Post } from './Post.js';
import { type PostVisibility } from './PostVisibility.js';

export interface PostPageQuery {
  readonly page: number;
  readonly size: number;
}

export interface AuthorPostPageQuery extends PostPageQuery {
  readonly visibility?: PostVisibility | undefined;
}

export interface PostRepositoryPage {
  readonly items: readonly Post[];
  readonly totalElements: number;
}

export interface PostRepository {
  save(post: Post): Promise<Post>;
  findById(id: number): Promise<Post | null>;
  findPublicPage(query: PostPageQuery): Promise<PostRepositoryPage>;
  findPageByAuthorId(authorId: number, query: AuthorPostPageQuery): Promise<PostRepositoryPage>;
  deleteById(id: number): Promise<boolean>;
}
