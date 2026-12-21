/**
 * 配置ソルバー: 見つけた解が、本物の操作ログとして通ることを確かめる
 */
import { describe, expect, it } from 'vitest';
import { commitShift, createDailyRun, getCurrentShift, replayOps } from '@chain-factory/sim';
import { solveDaily, solveShift } from '../src/solver/dailySolver';
import { layoutCost, toOps } from '../src/solver/layoutSolver';

describe('配置ソルバー', () => {
  it('解を操作ログに直すと、予算どおりに再生でき、同じ出荷量になる', () => {
    const state = createDailyRun('2026-12-21', { practice: true });
    const { problem, best, solved } = solveShift(state, 6, 12_000);
    expect(solved).toBe(true);
    const replayed = replayOps(state, toOps(state, problem, best.layout));
    if (!replayed.ok) throw new Error(replayed.error);
    expect(state.budget - replayed.state.budget).toBe(layoutCost(problem, best.layout));
    const committed = commitShift(replayed.state);
    if ('error' in committed) throw new Error(committed.error);
    expect(committed.result.score).toBe(best.score);
    expect(best.score).toBeGreaterThanOrEqual(BigInt(getCurrentShift(state).quota));
  });

  it('デイリー1日分を解ける。同じ条件なら同じ結果になる', () => {
    const a = solveDaily('2026-12-21', 6, 12_000);
    expect(a.cleared).toBe(3);
    expect(solveDaily('2026-12-21', 6, 12_000)).toEqual(a);
  });
});
