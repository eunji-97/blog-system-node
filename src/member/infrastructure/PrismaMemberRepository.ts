import { Prisma, type MemberRecord, type PrismaClient } from '@prisma/client';
import { resolvePrismaClient } from '../../common/infrastructure/PrismaTransactionManager.js';
import { Email } from '../domain/Email.js';
import { Member } from '../domain/Member.js';
import { MemberDomainException } from '../domain/MemberDomainException.js';
import { MemberErrorCode } from '../domain/MemberErrorCode.js';
import { type MemberRepository } from '../domain/MemberRepository.js';
import { Nickname } from '../domain/Nickname.js';
import { PasswordHash } from '../domain/PasswordHash.js';

function toDomain(record: MemberRecord): Member {
  return Member.reconstitute(
    record.id,
    Email.create(record.email),
    PasswordHash.create(record.passwordHash),
    Nickname.create(record.nickname),
  );
}

function matchesUniqueTarget(target: unknown, keyword: string): boolean {
  if (typeof target === 'string') {
    return target.toLowerCase().includes(keyword);
  }
  if (Array.isArray(target)) {
    return target.some((item) => typeof item === 'string' && item.toLowerCase().includes(keyword));
  }
  return false;
}

function mapUniqueConstraintError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    const target = error.meta?.['target'];
    if (matchesUniqueTarget(target, 'email')) {
      throw new MemberDomainException(MemberErrorCode.DUPLICATE_EMAIL);
    }
    if (matchesUniqueTarget(target, 'nickname')) {
      throw new MemberDomainException(MemberErrorCode.DUPLICATE_NICKNAME);
    }
  }
  throw error;
}

export class PrismaMemberRepository implements MemberRepository {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async save(member: Member): Promise<Member> {
    const client = resolvePrismaClient(this.prisma);
    try {
      if (member.id === null) {
        const record = await client.memberRecord.create({
          data: {
            email: member.email.value,
            passwordHash: member.passwordHash.value,
            nickname: member.nickname.value,
          },
        });
        return toDomain(record);
      }

      const record = await client.memberRecord.update({
        where: { id: member.id },
        data: {
          email: member.email.value,
          passwordHash: member.passwordHash.value,
          nickname: member.nickname.value,
        },
      });
      return toDomain(record);
    } catch (error) {
      mapUniqueConstraintError(error);
    }
  }

  public async existsByEmail(email: Email): Promise<boolean> {
    const count = await resolvePrismaClient(this.prisma).memberRecord.count({
      where: { email: email.value },
    });
    return count > 0;
  }

  public async existsByNickname(nickname: Nickname): Promise<boolean> {
    const count = await resolvePrismaClient(this.prisma).memberRecord.count({
      where: { nickname: nickname.value },
    });
    return count > 0;
  }

  public async findByEmail(email: Email): Promise<Member | null> {
    const record = await resolvePrismaClient(this.prisma).memberRecord.findUnique({
      where: { email: email.value },
    });
    return record === null ? null : toDomain(record);
  }

  public async findById(id: number): Promise<Member | null> {
    const record = await resolvePrismaClient(this.prisma).memberRecord.findUnique({
      where: { id },
    });
    return record === null ? null : toDomain(record);
  }

  public async findAllByIds(ids: readonly number[]): Promise<Member[]> {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) {
      return [];
    }
    const records = await resolvePrismaClient(this.prisma).memberRecord.findMany({
      where: { id: { in: uniqueIds } },
    });
    return records.map(toDomain);
  }
}
