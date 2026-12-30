import { type CommentRecord, type PrismaClient } from '@prisma/client';
import { resolvePrismaClient } from '../../common/infrastructure/PrismaTransactionManager.js';
import { Comment } from '../domain/Comment.js';
import { CommentContent } from '../domain/CommentContent.js';
import {
  type CommentPageQuery,
  type CommentRepository,
  type CommentRepositoryPage,
} from '../domain/CommentRepository.js';

function toDomain(record: CommentRecord): Comment {
  return Comment.reconstitute(
    record.id,
    record.postId,
    record.authorId,
    CommentContent.create(record.content),
    record.createdAt,
    record.updatedAt,
    record.parentId,
  );
}

export class PrismaCommentRepository implements CommentRepository {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async save(comment: Comment): Promise<Comment> {
    const client = resolvePrismaClient(this.prisma);
    if (comment.id === null) {
      const record = await client.commentRecord.create({
        data: {
          postId: comment.postId,
          parentId: comment.parentId,
          authorId: comment.authorId,
          content: comment.content.value,
          createdAt: comment.createdAt,
          updatedAt: comment.updatedAt,
        },
      });
      return toDomain(record);
    }

    const record = await client.commentRecord.update({
      where: { id: comment.id },
      data: {
        content: comment.content.value,
        updatedAt: comment.updatedAt,
      },
    });
    return toDomain(record);
  }

  public async findById(id: number): Promise<Comment | null> {
    const record = await resolvePrismaClient(this.prisma).commentRecord.findUnique({
      where: { id },
    });
    return record === null ? null : toDomain(record);
  }

  public async findRootPageByPostId(
    postId: number,
    query: CommentPageQuery,
  ): Promise<CommentRepositoryPage> {
    const client = resolvePrismaClient(this.prisma);
    const records = await client.commentRecord.findMany({
      where: { postId, parentId: null },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      skip: query.page * query.size,
      take: query.size,
    });
    const totalElements = await client.commentRecord.count({ where: { postId, parentId: null } });
    return {
      items: records.map(toDomain),
      totalElements,
    };
  }

  public async findRepliesByParentIds(parentIds: readonly number[]): Promise<readonly Comment[]> {
    if (parentIds.length === 0) {
      return [];
    }

    const records = await resolvePrismaClient(this.prisma).commentRecord.findMany({
      where: { parentId: { in: [...parentIds] } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return records.map(toDomain);
  }

  public async deleteById(id: number): Promise<boolean> {
    const result = await resolvePrismaClient(this.prisma).commentRecord.deleteMany({
      where: { id },
    });
    return result.count > 0;
  }

  public async deleteAllByParentId(parentId: number): Promise<number> {
    const result = await resolvePrismaClient(this.prisma).commentRecord.deleteMany({
      where: { parentId },
    });
    return result.count;
  }

  public async deleteAllByPostId(postId: number): Promise<number> {
    const result = await resolvePrismaClient(this.prisma).commentRecord.deleteMany({
      where: { postId },
    });
    return result.count;
  }
}
