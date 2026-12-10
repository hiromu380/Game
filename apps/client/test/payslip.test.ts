import { commitShift, createRun, type RunState } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import { payslip } from '../src/state/payslip';

/** スイッチ → 増幅ギア×5 → 出荷口（どのシードでも 32 を出荷する） */
function strongRun(): RunState {
  const run = createRun(7);
  const cells = run.board.cells.slice();
  const row = 3 * run.board.width;
  cells[row] = { id: 'switch', dir: 1 };
  for (let i = 1; i <= 5; i++) cells[row + i] = { id: 'gear', dir: 1 };
  cells[row + 6] = { id: 'dock', dir: 1 };
  return { ...run, board: { ...run.board, cells }, budget: 4 };
}

describe('次のシフトの予算の内訳', () => {
  it('残予算 + 報酬 + 収入 + 支給 = 次の予算', () => {
    const run = strongRun();
    const committed = commitShift(run);
    if ('error' in committed) throw new Error(committed.error);
    expect(committed.outcome.cleared).toBe(true);
    const slip = payslip(run, committed.state, committed.result.income);
    expect(slip).not.toBeNull();
    expect(slip!.leftover).toBe(4);
    expect(slip!.leftover + slip!.reward + slip!.income + slip!.allowance).toBe(slip!.total);
    expect(slip!.total).toBe(committed.state.budget);
  });

  it('脱落したとき・合計が合わないときは出さない', () => {
    const run = strongRun();
    const committed = commitShift(run);
    if ('error' in committed) throw new Error(committed.error);
    expect(payslip(run, { ...committed.state, phase: 'failed' }, 0)).toBeNull();
    expect(payslip(run, { ...committed.state, budget: 999 }, 0)).toBeNull();
  });
});
