/**
 * このランで更新した自己ベスト（ラン終了画面で「自己ベスト更新！」として見せる）
 *
 * メタ進行の記録（MetaRecords）を、ランを反映する前と比べるだけ。セーブデータは増やさない。
 * 初めてのラン（比べる記録がない）は、何でも更新になってしまうので出さない。
 * 延長戦の後の2回目の記録では、まだ記録していないシフトだけを比べる（recordRun と同じ範囲）。
 */
import {
  scoreCompare,
  scoreFromString,
  SCORE_ZERO,
  scoreMax,
  type MetaRecords,
  type RunState,
} from '@chain-factory/sim';

export type NewRecordKind = 'shiftScore' | 'chain' | 'reach';

export interface NewRecord {
  kind: NewRecordKind;
  /** 表示する値（出荷量は文字列の整数、連鎖数・到達シフトは数） */
  value: string;
}

/** before: ランを反映する前の記録。run: 終わったラン（記録を反映する前の状態） */
export function findNewRecords(before: MetaRecords, run: RunState): NewRecord[] {
  if (before.runsPlayed === 0 || run.phase === 'building') return [];
  const shifts = run.history.slice(run.metaRecordedShifts);
  if (shifts.length === 0) return [];
  const records: NewRecord[] = [];

  const bestScore = shifts.reduce(
    (best, s) => scoreMax(best, scoreFromString(s.score)),
    SCORE_ZERO,
  );
  if (scoreCompare(bestScore, scoreFromString(before.bestShiftScore)) > 0) {
    records.push({ kind: 'shiftScore', value: bestScore.toString() });
  }
  const bestChain = Math.max(...shifts.map((s) => s.chainCount));
  if (bestChain > before.bestChain) records.push({ kind: 'chain', value: String(bestChain) });
  const reached = shifts.at(-1)!.shiftIndex;
  if (reached > before.bestShiftReached) {
    records.push({ kind: 'reach', value: String(reached + 1) });
  }
  return records;
}
