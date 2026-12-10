/**
 * 試運転の前の並びとの差（playback/trialDelta.ts）
 */
import { createRun, scoreOf, setPart } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import { trialDelta } from '../src/playback/trialDelta';

const run = createRun(5);
const moved = { ...run, board: setPart(run.board, 0, 0, { id: 'gear', dir: 1 }) };
const record = { board: run.board, shiftIndex: run.shiftIndex, score: '120' };

describe('試運転の前の並びとの差', () => {
  it('並びを変えたときだけ比べる（同じ並び・別のシフト・初回は出さない）', () => {
    expect(trialDelta(null, moved, scoreOf(10))).toBeNull();
    expect(trialDelta(record, run, scoreOf(10))).toBeNull();
    expect(
      trialDelta({ ...record, shiftIndex: run.shiftIndex + 1 }, moved, scoreOf(10)),
    ).toBeNull();
  });

  it('増えた・減った・同じを、大きさと前回の値つきで返す', () => {
    expect(trialDelta(record, moved, scoreOf(200))).toEqual({
      sign: 1,
      amount: '80',
      previous: '120',
    });
    expect(trialDelta(record, moved, scoreOf(20))).toEqual({
      sign: -1,
      amount: '100',
      previous: '120',
    });
    expect(trialDelta(record, moved, scoreOf(120))?.sign).toBe(0);
  });
});
