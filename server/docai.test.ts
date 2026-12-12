import { describe, expect, it, vi } from 'vitest';
import { runAnalysis } from './docai';

const statements = vi.hoisted(() => ({
  executeStatement: vi.fn(),
  getResultData: vi.fn(),
}));

vi.mock('@databricks/appkit', () => ({
  getExecutionContext: () => ({ client: { statementExecution: statements } }),
  getWarehouseId: () => Promise.resolve('warehouse'),
}));

describe('runAnalysis', () => {
  it('reads every result chunk in order', async () => {
    statements.executeStatement.mockResolvedValueOnce({
      statementId: 'statement',
      status: { state: 'SUCCEEDED' },
      result: { dataArray: [['dbfs:/Volumes/first', '[]']], nextChunkIndex: 1 },
    });
    statements.getResultData
      .mockResolvedValueOnce({ dataArray: [['dbfs:/Volumes/second', '[]']], nextChunkIndex: 2 })
      .mockResolvedValueOnce({ dataArray: [['dbfs:/Volumes/third', '[]']] });

    const result = await runAnalysis('SELECT 1');
    expect(result.rows.map((row) => row.path)).toEqual([
      '/Volumes/first', '/Volumes/second', '/Volumes/third',
    ]);
    expect(statements.getResultData).toHaveBeenNthCalledWith(1, { statementId: 'statement', chunkIndex: 1 });
    expect(statements.getResultData).toHaveBeenNthCalledWith(2, { statementId: 'statement', chunkIndex: 2 });
  });
});
