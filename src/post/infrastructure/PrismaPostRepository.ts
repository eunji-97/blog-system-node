import { type PostRecord, type PrismaClient } from '@prisma/client';
import { resolvePrismaClient } from '../../common/infrastructure/PrismaTransactionManager.js';
import { Post } from '../domain/Post.js';
import { PostContent } from '../domain/PostContent.js';
import {
  type AuthorPostPageQuery,
  type PostPageQuery,
  type PostRepository,
  type PostRepositoryPage,
} from '../domain/PostRepository.js';
import { PostTitle } from '../domain/PostTitle.js';
import { parsePostVisibility, PostVisibility } from '../domain/PostVisibility.js';

function toDomain(record: PostRecord): Post {
  return Post.reconstitute(
    record.id,
    record.authorId,
    PostTitle.create(record.title),
    PostContent.create(record.content),
    record.createdAt,
    record.updatedAt,
    parsePostVisibility(record.visibility),
  );
}

export class PrismaPostRepository implements PostRepository {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async save(post: Post): Promise<Post> {
    const client = resolvePrismaClient(this.prisma);
    if (post.id === null) {
      const record = await client.postRecord.create({
        data: {
          authorId: post.authorId,
          title: post.title.value,
          content: post.content.value,
          visibility: post.visibility,
          createdAt: post.createdAt,
          updatedAt: post.updatedAt,
        },
      });
      return toDomain(record);
    }

    const record = await client.postRecord.update({
      where: { id: post.id },
      data: {
        title: post.title.value,
        content: post.content.value,
        visibility: post.visibility,
        updatedAt: post.updatedAt,
      },
    });
    return toDomain(record);
  }

  public async findById(id: number): Promise<Post | null> {
    const record = await resolvePrismaClient(this.prisma).postRecord.findUnique({
      where: { id },
    });
    return record === null ? null : toDomain(record);
  }

  public async findPublicPage(query: PostPageQuery): Promise<PostRepositoryPage> {
    const client = resolvePrismaClient(this.prisma);
    const where = { visibility: PostVisibility.PUBLIC };
    const records = await client.postRecord.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.size,
      take: query.size,
    });
    const totalElements = await client.postRecord.count({ where });
    return {
      items: records.map(toDomain),
      totalElements,
    };
  }

  public async findPageByAuthorId(
    authorId: number,
    query: AuthorPostPageQuery,
  ): Promise<PostRepositoryPage> {
    const client = resolvePrismaClient(this.prisma);
    const where =
      query.visibility === undefined ? { authorId } : { authorId, visibility: query.visibility };
    const records = await client.postRecord.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.size,
      take: query.size,
    });
    const totalElements = await client.postRecord.count({ where });
    return {
      items: records.map(toDomain),
      totalElements,
    };
  }

  public async deleteById(id: number): Promise<boolean> {
    const result = await resolvePrismaClient(this.prisma).postRecord.deleteMany({
      where: { id },
    });
    return result.count > 0;
  }
}
