import { Prisma, type PrismaClient, type RefreshTokenRecord } from '@prisma/client';
import {
  getActiveTransactionClient,
  resolvePrismaClient,
} from '../../common/infrastructure/PrismaTransactionManager.js';
import { AuthErrorCode } from '../domain/AuthErrorCode.js';
import { AuthException } from '../domain/AuthException.js';
import { RefreshToken } from '../domain/RefreshToken.js';
import { RefreshTokenHash } from '../domain/RefreshTokenHash.js';
import { type RefreshTokenRepository } from '../domain/RefreshTokenRepository.js';

function toDomain(record: RefreshTokenRecord): RefreshToken {
  return RefreshToken.reconstitute(
    record.id,
    record.memberId,
    RefreshTokenHash.create(record.tokenHash),
    record.tokenFamily,
    record.issuedAt,
    record.expiresAt,
    record.revoked,
  );
}

function mapUniqueConstraintError(error: unknown): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
    throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
  }
  throw error;
}

export class PrismaRefreshTokenRepository implements RefreshTokenRepository {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public async save(token: RefreshToken): Promise<RefreshToken> {
    try {
      const record = await resolvePrismaClient(this.prisma).refreshTokenRecord.create({
        data: {
          memberId: token.memberId,
          tokenHash: token.tokenHash.value,
          tokenFamily: token.tokenFamily,
          issuedAt: token.issuedAt,
          expiresAt: token.expiresAt,
          revoked: token.revoked,
        },
      });
      return toDomain(record);
    } catch (error) {
      mapUniqueConstraintError(error);
    }
  }

  public async findByTokenHash(tokenHash: RefreshTokenHash): Promise<RefreshToken | null> {
    const record = await resolvePrismaClient(this.prisma).refreshTokenRecord.findUnique({
      where: { tokenHash: tokenHash.value },
    });
    return record === null ? null : toDomain(record);
  }

  public async findAllByTokenFamily(tokenFamily: string): Promise<RefreshToken[]> {
    const records = await resolvePrismaClient(this.prisma).refreshTokenRecord.findMany({
      where: { tokenFamily },
    });
    return records.map(toDomain);
  }

  public async rotate(revokedToken: RefreshToken, newToken: RefreshToken): Promise<RefreshToken> {
    if (revokedToken.id === null) {
      throw new AuthException(AuthErrorCode.INVALID_REFRESH_TOKEN);
    }
    const newData = {
      memberId: newToken.memberId,
      tokenHash: newToken.tokenHash.value,
      tokenFamily: newToken.tokenFamily,
      issuedAt: newToken.issuedAt,
      expiresAt: newToken.expiresAt,
      revoked: false,
    };
    try {
      const activeTx = getActiveTransactionClient();
      if (activeTx !== undefined) {
        await activeTx.refreshTokenRecord.update({
          where: { id: revokedToken.id },
          data: { revoked: true },
        });
        const created = await activeTx.refreshTokenRecord.create({ data: newData });
        return toDomain(created);
      }

      const [, created] = await this.prisma.$transaction([
        this.prisma.refreshTokenRecord.update({
          where: { id: revokedToken.id },
          data: { revoked: true },
        }),
        this.prisma.refreshTokenRecord.create({ data: newData }),
      ]);
      return toDomain(created);
    } catch (error) {
      mapUniqueConstraintError(error);
    }
  }

  public async revokeAllByTokenFamily(tokenFamily: string): Promise<number> {
    const result = await resolvePrismaClient(this.prisma).refreshTokenRecord.updateMany({
      where: { tokenFamily, revoked: false },
      data: { revoked: true },
    });
    return result.count;
  }

  public async revokeAllByMemberId(memberId: number): Promise<number> {
    const result = await resolvePrismaClient(this.prisma).refreshTokenRecord.updateMany({
      where: { memberId, revoked: false },
      data: { revoked: true },
    });
    return result.count;
  }
}
