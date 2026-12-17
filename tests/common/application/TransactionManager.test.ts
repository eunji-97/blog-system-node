import { describe, expect, it } from 'vitest';
import { NoopTransactionManager } from '../../../src/common/application/TransactionManager.js';

describe('NoopTransactionManager', () => {
  it('전달된 비동기 작업을 실행하고 반환값을 그대로 돌려준다', async () => {
    const transactionManager = new NoopTransactionManager();

    const result = await transactionManager.runInTransaction(() => Promise.resolve('committed'));

    expect(result).toBe('committed');
  });

  it('작업 내부 예외를 그대로 전파한다', async () => {
    const transactionManager = new NoopTransactionManager();

    await expect(
      transactionManager.runInTransaction(() => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom');
  });
});
