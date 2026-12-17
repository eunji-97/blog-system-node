import { AsyncLocalStorage } from 'node:async_hooks';
import { type Prisma, type PrismaClient } from '@prisma/client';
import { type TransactionManager } from '../application/TransactionManager.js';

export type PrismaClientLike = PrismaClient | Prisma.TransactionClient;

const transactionStorage = new AsyncLocalStorage<Prisma.TransactionClient>();

export function getActiveTransactionClient(): Prisma.TransactionClient | undefined {
  return transactionStorage.getStore();
}

export function resolvePrismaClient(prisma: PrismaClient): PrismaClientLike {
  return transactionStorage.getStore() ?? prisma;
}

export class PrismaTransactionManager implements TransactionManager {
  private readonly prisma: PrismaClient;

  public constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  public runInTransaction<T>(work: () => Promise<T>): Promise<T> {
    if (transactionStorage.getStore() !== undefined) {
      return work();
    }
    return this.prisma.$transaction((tx) => transactionStorage.run(tx, work));
  }
}
