/**
 * 昨日の配置を呼び出す（2日目以降の朝。毎日の組み直しの手間を省く）
 *
 * 前の日の最後の盤面（RunState.previousDayBoard）のとおりに、手持ちのパーツを置く「配置」の操作の列を作る。
 * 新しい操作は足さず、ふつうの配置の操作として記録する（デイリーのサーバー検証でもそのまま再生できる）。
 * - 今日は置けないマス（ステージの使用不可・ボス）、もう何か置いてあるマス、手持ちにないパーツは飛ばす
 * - 盤面の左上から順に置く（手持ちが足りないときは、先にあるほうが優先）
 */
import { getPart } from '../core/board';
import type { RunOp } from './ops';
import { placePart } from './build';
import type { RunState } from './types';

/** 昨日の配置を呼び出す操作の列（置けるものが1つもなければ空） */
export function planRestoreLayout(state: RunState): RunOp[] {
  const previous = state.previousDayBoard;
  if (!previous || state.phase !== 'building') return [];
  if (previous.width !== state.board.width || previous.height !== state.board.height) return [];
  const ops: RunOp[] = [];
  let current = state;
  for (let y = 0; y < previous.height; y++) {
    for (let x = 0; x < previous.width; x++) {
      const part = getPart(previous, x, y);
      if (!part) continue;
      const result = placePart(current, part.id, x, y, part.dir);
      if (!result.ok) continue;
      ops.push({ op: 'place', partId: part.id, x, y, dir: part.dir });
      current = result.state;
    }
  }
  return ops;
}
