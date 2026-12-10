import { abandonRun, commitShift, createRun, type RunState } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import { reachedShift } from '../src/state/runSummary';

/** スイッチ → 増幅ギア×5 → 出荷口（どのシードでも 32 を出荷する） */
function strongRun(): RunState {
  const run = createRun(7);
  const cells = run.board.cells.slice();
  const row = 3 * run.board.width;
  cells[row] = { id: 'switch', dir: 1 };
  for (let i = 1; i <= 5; i++) cells[row + i] = { id: 'gear', dir: 1 };
  cells[row + 6] = { id: 'dock', dir: 1 };
  return { ...run, board: { ...run.board, cells } };
}

describe('到達したシフト', () => {
  it('最初のシフトで諦めても「シフト 1 まで到達」', () => {
    const given = abandonRun(createRun(7));
    expect(given).not.toBeNull();
    expect(reachedShift(given!)).toBe(1);
  });
  it('1シフトをクリアしてから諦めたら 2', () => {
    const committed = commitShift(strongRun());
    if ('error' in committed) throw new Error(committed.error);
    const given = abandonRun(committed.state);
    expect(reachedShift(given!)).toBe(2);
  });
});
