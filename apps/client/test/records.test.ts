import { createInitialMeta, createRun, type MetaRecords, type RunState } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import { findNewRecords, findShiftRecords } from '../src/state/records';

function endedRun(shifts: { score: string; chain: number; cleared?: boolean }[]): RunState {
  const run = createRun(1);
  const history = shifts.map((s, i) => ({
    shiftIndex: i,
    score: s.score,
    quota: 1,
    cleared: s.cleared ?? true,
    chainCount: s.chain,
    income: 0,
    boss: null,
  }));
  return { ...run, history, phase: history.at(-1)!.cleared ? 'cleared' : 'failed' };
}

const played: MetaRecords = {
  ...createInitialMeta().records,
  runsPlayed: 3,
  bestShiftScore: '500',
  bestChain: 10,
  bestShiftReached: 2,
};

describe('自己ベスト', () => {
  it('1シフトの出荷量・連鎖数・到達シフトのうち、超えたものだけを返す', () => {
    const run = endedRun([
      { score: '100', chain: 4 },
      { score: '900', chain: 8 },
      { score: '50', chain: 12, cleared: false },
    ]);
    expect(findNewRecords(played, run)).toEqual([
      { kind: 'shiftScore', value: '900' },
      { kind: 'chain', value: '12' },
    ]);
  });

  it('前より先のシフトまで進んだら到達シフトも更新（1始まりで返す）', () => {
    const run = endedRun([
      { score: '1', chain: 1 },
      { score: '1', chain: 1 },
      { score: '1', chain: 1 },
      { score: '1', chain: 1, cleared: false },
    ]);
    expect(findNewRecords(played, run)).toEqual([{ kind: 'reach', value: '4' }]);
  });

  it('同じ値は更新ではない', () => {
    const run = endedRun([{ score: '500', chain: 10, cleared: false }]);
    expect(findNewRecords(played, run)).toEqual([]);
  });

  it('初めてのランでは出さない', () => {
    const run = endedRun([{ score: '999', chain: 99, cleared: false }]);
    expect(findNewRecords(createInitialMeta().records, run)).toEqual([]);
  });

  it('延長戦の後は、まだ記録していないシフトだけを比べる', () => {
    const run = {
      ...endedRun([
        { score: '9999', chain: 99 },
        { score: '1', chain: 1, cleared: false },
      ]),
      metaRecordedShifts: 1,
    };
    expect(findNewRecords(played, run)).toEqual([]);
  });
});

describe('履歴の棒', () => {
  it('ノルマちょうどで真ん中、届かなければ割合、超えた分は桁で伸びて100倍で端', async () => {
    const { quotaBarPercent } = await import('../src/ui/quotaBar');
    expect(quotaBarPercent('50', 100)).toBe(25);
    expect(quotaBarPercent('100', 100)).toBe(50);
    expect(quotaBarPercent('1000', 100)).toBe(75);
    expect(quotaBarPercent('10000', 100)).toBe(100);
    expect(quotaBarPercent('9'.repeat(400), 100)).toBe(100);
  });
});

describe('本番1回の自己ベスト', () => {
  it('前のランの記録と、このランの済んだシフトの両方を超えたときだけ印を出す', () => {
    const run = { ...endedRun([{ score: '800', chain: 14 }]), phase: 'building' as const };
    expect(findShiftRecords(played, run, '850', 12)).toEqual({ score: true, chain: false });
    expect(findShiftRecords(played, run, '900', 15)).toEqual({ score: true, chain: true });
    expect(findShiftRecords(played, run, '700', 13)).toEqual({ score: false, chain: false });
  });

  it('初めてのランでは出さない', () => {
    const run = createRun(1);
    expect(findShiftRecords(createInitialMeta().records, run, '999', 99)).toEqual({
      score: false,
      chain: false,
    });
  });
});
