import { type Post } from './Post.js';

export interface PostPageQuery {
  readonly page: number;
  readonly size: number;
}

export interface PostRepositoryPage {
  readonly items: readonly Post[];
  readonly totalElements: number;
}

export interface PostRepository {
  save(post: Post): Promise<Post>;
  findById(id: number): Promise<Post | null>;
  findPage(query: PostPageQuery): Promise<PostRepositoryPage>;
  deleteById(id: number): Promise<boolean>;
}
