/**
 * 本番の前の確認: このまま押すと失敗しそうな理由（画面に依存しない純粋な関数。表示は ui/CommitConfirm.tsx）
 *
 * 本番はやり直せず、ノルマに届かなければランが終わる。うっかり押して終わらないよう、
 * 盤面と直前の試運転から分かる「危ない理由」を確認の画面に出す。ゲームのルールは変えない（押せば本番は走る）。
 */
import {
  getCurrentShift,
  scoreCompare,
  scoreFromString,
  scoreOf,
  type Board,
  type RunState,
} from '@chain-factory/sim';

/** 直前の試運転（その盤面・シフトで出た出荷量） */
export interface TrialRecord {
  board: Board;
  shiftIndex: number;
  /** 出荷量（数字の文字列） */
  score: string;
  /** 同じ並び・同じシフトで試運転した全部の出荷量（古い順。ポンコツロボがあると回ごとに変わる） */
  scores?: string[];
}

/** 本番ボタンの近くに出す見込み（試運転の結果から。ui/ControlsPanel.tsx） */
export type TrialForecast =
  /** 今の並びではまだ試運転していない */
  | { kind: 'untested' }
  /**
   * 試運転の結果。min・max は出た出荷量の幅（1回なら同じ）。
   * reaches: 全部ノルマ以上 → 'all'、一部 → 'some'、届いたことがない → 'none'
   */
  | {
      kind: 'tested';
      min: string;
      max: string;
      count: number;
      quota: number;
      reaches: 'all' | 'some' | 'none';
    };

export function trialForecast(run: RunState, lastTrial: TrialRecord | null): TrialForecast {
  const tested =
    lastTrial && lastTrial.board === run.board && lastTrial.shiftIndex === run.shiftIndex;
  if (!tested) return { kind: 'untested' };
  const scores = (lastTrial.scores ?? [lastTrial.score]).map(scoreFromString);
  const quota = getCurrentShift(run).quota;
  const goal = scoreOf(quota);
  let min = scores[0]!;
  let max = scores[0]!;
  let met = 0;
  for (const s of scores) {
    if (scoreCompare(s, min) < 0) min = s;
    if (scoreCompare(s, max) > 0) max = s;
    if (scoreCompare(s, goal) >= 0) met++;
  }
  return {
    kind: 'tested',
    min: min.toString(),
    max: max.toString(),
    count: scores.length,
    quota,
    reaches: met === scores.length ? 'all' : met > 0 ? 'some' : 'none',
  };
}

export type CommitWarning =
  /** 盤面にスイッチがない（信号が出ないので出荷量は 0） */
  | { kind: 'noSwitch' }
  /** 盤面に出荷口がない（出荷量は 0） */
  | { kind: 'noDock' }
  /** 今の並びではまだ試運転していない */
  | { kind: 'untested' }
  /** 直前の試運転がノルマに届いていない */
  | { kind: 'short'; score: string; quota: number };

export function commitWarnings(run: RunState, lastTrial: TrialRecord | null): CommitWarning[] {
  const cells = run.board.cells;
  const hasSwitch = cells.some((c) => c?.id === 'switch');
  const hasDock = cells.some((c) => c?.id === 'dock');
  // 置いていないものがあれば、試運転するまでもなく 0 なので、それだけを伝える
  if (!hasSwitch || !hasDock) {
    return [
      ...(hasSwitch ? [] : [{ kind: 'noSwitch' as const }]),
      ...(hasDock ? [] : [{ kind: 'noDock' as const }]),
    ];
  }
  // 盤面は作り直すたびに新しいオブジェクトになるので、同じオブジェクトなら同じ並び
  const tested =
    lastTrial && lastTrial.board === run.board && lastTrial.shiftIndex === run.shiftIndex;
  if (!tested) return [{ kind: 'untested' }];
  const quota = getCurrentShift(run).quota;
  if (scoreCompare(scoreFromString(lastTrial.score), scoreOf(quota)) < 0) {
    return [{ kind: 'short', score: lastTrial.score, quota }];
  }
  return [];
}
