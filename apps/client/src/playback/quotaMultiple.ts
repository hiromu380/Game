/**
 * 出荷量がノルマの何倍か（結果パネルで「ノルマの ○ 倍」と出す。桁の大きさを実感させるため）
 */
import { scoreCompare, scoreDiv, scoreOf, type Score } from '@chain-factory/sim';
import { EFFECTS_CONFIG } from '../config/effects';

/** ノルマの何倍か（切り捨て）。表示の下限（設定値）に届かないとき・ノルマが 0 以下のときは null */
export function quotaMultiple(score: Score, quota: number): Score | null {
  if (quota <= 0) return null;
  const times = scoreDiv(score, quota);
  return scoreCompare(times, scoreOf(EFFECTS_CONFIG.quotaMultipleMin)) >= 0 ? times : null;
}
