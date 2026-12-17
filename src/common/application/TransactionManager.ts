export interface TransactionManager {
  runInTransaction<T>(work: () => Promise<T>): Promise<T>;
}

export class NoopTransactionManager implements TransactionManager {
  public runInTransaction<T>(work: () => Promise<T>): Promise<T> {
    return work();
  }
}
