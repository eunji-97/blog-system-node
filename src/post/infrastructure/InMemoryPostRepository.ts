import { Post } from '../domain/Post.js';
import {
  type PostPageQuery,
  type PostRepository,
  type PostRepositoryPage,
} from '../domain/PostRepository.js';

function clonePost(id: number, post: Post): Post {
  return Post.reconstitute(
    id,
    post.authorId,
    post.title,
    post.content,
    post.createdAt,
    post.updatedAt,
  );
}

export class InMemoryPostRepository implements PostRepository {
  private readonly store = new Map<number, Post>();
  private nextId = 1;

  public save(post: Post): Promise<Post> {
    const assignedId = post.id ?? this.nextId++;
    const stored = clonePost(assignedId, post);
    this.store.set(assignedId, stored);
    return Promise.resolve(clonePost(assignedId, stored));
  }

  public findById(id: number): Promise<Post | null> {
    const found = this.store.get(id);
    if (found?.id === null || found === undefined) {
      return Promise.resolve(null);
    }
    return Promise.resolve(clonePost(found.id, found));
  }

  public findPage(query: PostPageQuery): Promise<PostRepositoryPage> {
    const sorted = Array.from(this.store.values()).sort((first, second) => {
      const timeDiff = second.createdAt.getTime() - first.createdAt.getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return (second.id ?? 0) - (first.id ?? 0);
    });

    const start = (query.page - 1) * query.size;
    const items = sorted
      .slice(start, start + query.size)
      .map((post) => clonePost(post.id ?? 0, post));

    return Promise.resolve({
      items,
      totalElements: sorted.length,
    });
  }

  public deleteById(id: number): Promise<boolean> {
    return Promise.resolve(this.store.delete(id));
  }

  public clear(): void {
    this.store.clear();
    this.nextId = 1;
  }
}
