import { Prisma, type MemberRecord, type PrismaClient } from '@prisma/client';
import { resolvePrismaClient } from '../../common/infrastructure/PrismaTransactionManager.js';
import { Email } from '../domain/Email.js';
import { Member } from '../domain/Member.js';
import { MemberDomainException } from '../domain/MemberDomainException.js';
import { MemberErrorCode } from '../domain/MemberErrorCode.js';
import { type MemberRepository } from '../domain/MemberRepository.js';
import { MemberStatus } from '../domain/MemberStatus.js';
import { Nickname } from '../domain/Nickname.js';
import { PasswordHash } from '../domain/PasswordHash.js';

function parseMemberStatus(status: string): MemberStatus {
  if (status === MemberStatus.ACTIVE || status === MemberStatus.WITHDRAWN) {
    return status;
  }
  throw new MemberDomainException(MemberErrorCode.INVALID_MEMBER_STATE);
}

function toDomain(record: MemberRecord): Member {
  return Member.reconstitute(
    record.id,
    record.email === null ? null : Email.create(record.email),
    record.passwordHash === null ? null : PasswordHash.create(record.passwordHash),
    record.nickname === null ? null : Nickname.create(record.nickname),
    parseMemberStatus(record.status),
    record.withdrawnAt,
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
    const data = {
      email: member.email?.value ?? null,
      passwordHash: member.passwordHash?.value ?? null,
      nickname: member.nickname?.value ?? null,
      status: member.status,
      withdrawnAt: member.withdrawnAt,
    };

    try {
      if (member.id === null) {
        const record = await client.memberRecord.create({ data });
        return toDomain(record);
      }

      const record = await client.memberRecord.update({
        where: { id: member.id },
        data,
      });
      return toDomain(record);
    } catch (error) {
      mapUniqueConstraintError(error);
    }
  }

  public async existsByEmail(email: Email): Promise<boolean> {
    const count = await resolvePrismaClient(this.prisma).memberRecord.count({
      where: { email: email.value, status: MemberStatus.ACTIVE },
    });
    return count > 0;
  }

  public async existsByNickname(nickname: Nickname): Promise<boolean> {
    const count = await resolvePrismaClient(this.prisma).memberRecord.count({
      where: { nickname: nickname.value, status: MemberStatus.ACTIVE },
    });
    return count > 0;
  }

  public async findByEmail(email: Email): Promise<Member | null> {
    const record = await resolvePrismaClient(this.prisma).memberRecord.findUnique({
      where: { email: email.value },
    });
    if (record === null) {
      return null;
    }
    const member = toDomain(record);
    return member.isActive() ? member : null;
  }

  public async findById(id: number): Promise<Member | null> {
    const record = await resolvePrismaClient(this.prisma).memberRecord.findUnique({
      where: { id },
    });
    return record === null ? null : toDomain(record);
  }

  public async findActiveById(id: number): Promise<Member | null> {
    const member = await this.findById(id);
    return member?.isActive() === true ? member : null;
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
