/**
 * 試運転の出荷量を、ひとつ前の試運転（並びを変える前）と比べる
 *
 * 並びを変えて試したとき、良くなったか悪くなったかをすぐ分かるようにする。
 * 同じ並びのままの試運転どうしは比べない（ポンコツロボの乱数の違いだけなので、増減に意味がない）。
 */
import {
  scoreAbs,
  scoreCompare,
  scoreFromString,
  scoreSub,
  scoreToString,
  SCORE_ZERO,
  type RunState,
  type Score,
} from '@chain-factory/sim';
import type { TrialRecord } from '../state/commitCheck';

export interface TrialDelta {
  /** 増えた: 1、減った: -1、同じ: 0 */
  sign: -1 | 0 | 1;
  /** 増減の大きさ（数字の文字列） */
  amount: string;
  /** 比べた前回の出荷量（数字の文字列） */
  previous: string;
}

export function trialDelta(
  previous: TrialRecord | null,
  run: RunState,
  score: Score,
): TrialDelta | null {
  if (!previous || previous.shiftIndex !== run.shiftIndex || previous.board === run.board) {
    return null;
  }
  const diff = scoreSub(score, scoreFromString(previous.score));
  const cmp = scoreCompare(diff, SCORE_ZERO);
  return {
    sign: cmp > 0 ? 1 : cmp < 0 ? -1 : 0,
    amount: scoreToString(scoreAbs(diff)),
    previous: previous.score,
  };
}
