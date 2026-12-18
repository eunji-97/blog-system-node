import { Prisma, type PrismaClient } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Email } from '../../../src/member/domain/Email.js';
import { Member } from '../../../src/member/domain/Member.js';
import { MemberErrorCode } from '../../../src/member/domain/MemberErrorCode.js';
import { MemberStatus } from '../../../src/member/domain/MemberStatus.js';
import { Nickname } from '../../../src/member/domain/Nickname.js';
import { PasswordHash } from '../../../src/member/domain/PasswordHash.js';
import { PrismaMemberRepository } from '../../../src/member/infrastructure/PrismaMemberRepository.js';

function createMockPrisma() {
  const memberRecord = {
    create: vi.fn(),
    update: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
    findMany: vi.fn(),
  };
  return {
    prisma: { memberRecord } as unknown as PrismaClient,
    memberRecord,
  };
}

describe('PrismaMemberRepository (unit)', () => {
  it('저장 및 조회 결과를 도메인 Member 엔티티로 변환한다', async () => {
    const { prisma, memberRecord } = createMockPrisma();
    const record = {
      id: 7,
      email: 'member@example.com',
      passwordHash: '$2b$10$hashed',
      nickname: '프리즈마1',
      status: MemberStatus.ACTIVE,
      withdrawnAt: null,
    };
    memberRecord.create.mockResolvedValue(record);
    memberRecord.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    memberRecord.findUnique.mockResolvedValueOnce(record).mockResolvedValueOnce(null);

    const repository = new PrismaMemberRepository(prisma);
    const saved = await repository.save(
      Member.register(
        Email.create('Member@Example.com'),
        PasswordHash.create('$2b$10$hashed'),
        Nickname.create('프리즈마1'),
      ),
    );

    expect(saved.id).toBe(7);
    expect(saved.email?.value).toBe('member@example.com');
    expect(await repository.existsByEmail(Email.create('member@example.com'))).toBe(true);
    expect(await repository.existsByNickname(Nickname.create('없는닉'))).toBe(false);
    expect((await repository.findByEmail(Email.create('member@example.com')))?.id).toBe(7);
    expect(await repository.findById(999)).toBeNull();
  });

  it('Prisma P2002 이메일 중복 오류를 DUPLICATE_EMAIL 도메인 예외로 변환한다', async () => {
    const { prisma, memberRecord } = createMockPrisma();
    memberRecord.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.3',
        meta: { target: 'uk_members_email' },
      }),
    );

    const repository = new PrismaMemberRepository(prisma);
    await expect(
      repository.save(
        Member.register(
          Email.create('dup@example.com'),
          PasswordHash.create('$2b$10$hashed'),
          Nickname.create('프리즈마1'),
        ),
      ),
    ).rejects.toMatchObject({
      errorCode: MemberErrorCode.DUPLICATE_EMAIL,
    });
  });

  it('Prisma P2002 닉네임 중복 오류(배열 target 포함)를 DUPLICATE_NICKNAME 도메인 예외로 변환한다', async () => {
    const { prisma, memberRecord } = createMockPrisma();
    memberRecord.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.3',
        meta: { target: ['nickname'] },
      }),
    );

    const repository = new PrismaMemberRepository(prisma);
    await expect(
      repository.save(
        Member.register(
          Email.create('unique@example.com'),
          PasswordHash.create('$2b$10$hashed'),
          Nickname.create('중복닉네임'),
        ),
      ),
    ).rejects.toMatchObject({
      errorCode: MemberErrorCode.DUPLICATE_NICKNAME,
    });
  });

  it('알 수 없는 Prisma 오류는 그대로 전파한다', async () => {
    const { prisma, memberRecord } = createMockPrisma();
    const unexpected = new Error('connection lost');
    memberRecord.create.mockRejectedValue(unexpected);

    const repository = new PrismaMemberRepository(prisma);
    await expect(
      repository.save(
        Member.register(
          Email.create('err@example.com'),
          PasswordHash.create('$2b$10$hashed'),
          Nickname.create('오류회원'),
        ),
      ),
    ).rejects.toThrow('connection lost');
  });

  it('식별자가 존재하는 회원 저장 시 update를 호출하고 P2002 닉네임 중복을 변환한다', async () => {
    const { prisma, memberRecord } = createMockPrisma();
    memberRecord.update.mockResolvedValueOnce({
      id: 7,
      email: 'member@example.com',
      passwordHash: '$2b$10$hashed',
      nickname: '변경프리즈마1',
      status: MemberStatus.ACTIVE,
      withdrawnAt: null,
    });

    const repository = new PrismaMemberRepository(prisma);
    const existing = Member.reconstitute(
      7,
      Email.create('member@example.com'),
      PasswordHash.create('$2b$10$hashed'),
      Nickname.create('기존프리즈마1'),
    );
    existing.changeNickname(Nickname.create('변경프리즈마1'));

    const updated = await repository.save(existing);
    expect(updated.id).toBe(7);
    expect(updated.nickname?.value).toBe('변경프리즈마1');
    expect(memberRecord.update).toHaveBeenCalledWith({
      where: { id: 7 },
      data: {
        email: 'member@example.com',
        passwordHash: '$2b$10$hashed',
        nickname: '변경프리즈마1',
        status: MemberStatus.ACTIVE,
        withdrawnAt: null,
      },
    });

    memberRecord.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '6.19.3',
        meta: { target: 'uk_members_nickname' },
      }),
    );
    await expect(repository.save(existing)).rejects.toMatchObject({
      errorCode: MemberErrorCode.DUPLICATE_NICKNAME,
    });
  });

  it('findAllByIds는 빈 배열이면 조회를 생략하고, 중복 식별자를 제거해 findMany로 일괄 조회한다', async () => {
    const { prisma, memberRecord } = createMockPrisma();
    memberRecord.findMany.mockResolvedValueOnce([
      {
        id: 1,
        email: 'a@example.com',
        passwordHash: '$2b$10$hash1',
        nickname: '회원일',
        status: MemberStatus.ACTIVE,
        withdrawnAt: null,
      },
      {
        id: 2,
        email: 'b@example.com',
        passwordHash: '$2b$10$hash2',
        nickname: '회원이',
        status: MemberStatus.ACTIVE,
        withdrawnAt: null,
      },
    ]);

    const repository = new PrismaMemberRepository(prisma);
    expect(await repository.findAllByIds([])).toEqual([]);
    expect(memberRecord.findMany).not.toHaveBeenCalled();

    const members = await repository.findAllByIds([1, 2, 1]);
    expect(memberRecord.findMany).toHaveBeenCalledWith({
      where: { id: { in: [1, 2] } },
    });
    expect(members.map((member) => member.id)).toEqual([1, 2]);
  });

  it('탈퇴 회원 저장·복원, findActiveById 제외 및 잘못된 상태 값 거절을 검증한다 (R40, R42)', async () => {
    const { prisma, memberRecord } = createMockPrisma();
    const withdrawnAt = new Date('2026-12-18T06:00:00.000Z');
    const withdrawnRecord = {
      id: 9,
      email: null,
      passwordHash: null,
      nickname: null,
      status: MemberStatus.WITHDRAWN,
      withdrawnAt,
    };
    memberRecord.update.mockResolvedValueOnce(withdrawnRecord);
    memberRecord.findUnique
      .mockResolvedValueOnce(withdrawnRecord)
      .mockResolvedValueOnce(withdrawnRecord)
      .mockResolvedValueOnce({
        id: 10,
        email: null,
        passwordHash: null,
        nickname: null,
        status: 'UNKNOWN',
        withdrawnAt,
      });

    const repository = new PrismaMemberRepository(prisma);
    const member = Member.reconstitute(
      9,
      Email.create('bye@example.com'),
      PasswordHash.create('$2b$10$hashed'),
      Nickname.create('탈퇴예정1'),
    );
    member.withdraw(withdrawnAt);

    const saved = await repository.save(member);
    expect(saved.isWithdrawn()).toBe(true);
    expect(saved.email).toBeNull();
    expect(saved.withdrawnAt?.toISOString()).toBe('2026-12-18T06:00:00.000Z');
    expect(memberRecord.update).toHaveBeenCalledWith({
      where: { id: 9 },
      data: {
        email: null,
        passwordHash: null,
        nickname: null,
        status: MemberStatus.WITHDRAWN,
        withdrawnAt,
      },
    });

    expect((await repository.findById(9))?.isWithdrawn()).toBe(true);
    expect(await repository.findActiveById(9)).toBeNull();
    await expect(repository.findById(10)).rejects.toMatchObject({
      errorCode: MemberErrorCode.INVALID_MEMBER_STATE,
    });
  });
});
