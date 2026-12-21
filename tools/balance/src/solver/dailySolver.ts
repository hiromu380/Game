/**
 * デイリー1日分を、配置ソルバーで解く
 *
 * 各シフトで、ノルマに届く組み立てを探す。見つけた解は操作ログにして、サーバーと同じ replayOps と
 * commitShift で確かめてから次のシフトへ進む（＝「解ける」と出た日は、実際に通る手順がある）。
 */
import {
  BALANCE,
  buildDailyConfig,
  buyOffer,
  commitShift,
  createDailyRun,
  getCurrentShift,
  replayOps,
  type BossModifierId,
  type RunState,
} from '@chain-factory/sim';
import { problemFromState, solveLayout, toOps } from './layoutSolver';

export interface DailyResult {
  dailyId: string;
  /** 今日の特殊ルール */
  rule: string;
  /** 夜のボス */
  boss: string;
  /** クリアできたシフト数 */
  cleared: number;
  /** 各シフトで見つけた出荷量（クリアできなかったシフトは、見つけた中の最大） */
  best: string[];
  quotas: number[];
  /** 買い方を全通り試したうえでの結果か（solveByAllPurchases） */
  exhaustive?: boolean;
}

/** デイリーを始める。dropRules は「今日の特殊ルール」の候補から外すルール（調整案を試すとき。本番の設定は変えない） */
function startDaily(dailyId: string, dropRules: readonly BossModifierId[]): RunState {
  const { daily } = BALANCE;
  const specialRules = daily.specialRules.filter((r) => !dropRules.includes(r));
  const balance = { ...BALANCE, daily: { ...daily, specialRules } };
  return createDailyRun(dailyId, {
    config: buildDailyConfig({ dailyId, practice: true, balance }),
  });
}

/** 1シフトを解く。restarts 回まで、乱数を変えてやり直す */
export function solveShift(state: RunState, restarts: number, iterations: number) {
  const problem = problemFromState(state);
  const target = BigInt(getCurrentShift(state).quota);
  let best = solveLayout(problem, { iterations, seed: 1, target });
  for (let r = 2; r <= restarts && best.score < target; r++) {
    const s = solveLayout(problem, { iterations, seed: r, target });
    if (s.score > best.score) best = s;
  }
  return { problem, best, solved: best.score >= target };
}

export function solveDaily(
  dailyId: string,
  restarts: number,
  iterations: number,
  dropRules: readonly BossModifierId[] = [],
): DailyResult {
  let state = startDaily(dailyId, dropRules);
  const out: DailyResult = {
    dailyId,
    rule: state.config.globalModifier?.id ?? '-',
    boss: state.config.bossPlan.find((b) => b)?.id ?? '-',
    cleared: 0,
    best: [],
    quotas: state.config.shifts.map((s) => s.quota),
  };
  while (state.phase === 'building') {
    const { problem, best, solved } = solveShift(state, restarts, iterations);
    out.best.push(best.score.toString());
    if (!solved) break;
    const replayed = replayOps(state, toOps(state, problem, best.layout));
    if (!replayed.ok) throw new Error(`${dailyId}: 解を再生できない（${replayed.error}）`);
    const committed = commitShift(replayed.state);
    if ('error' in committed || !committed.outcome.cleared) {
      throw new Error(`${dailyId}: 見つけた解が本番で通らない`);
    }
    out.cleared++;
    state = committed.state;
  }
  return out;
}

/**
 * 買い方を全通り試して解く（リロールのない「部品不足」の日だけ。商品が少ないので全部試せる）
 *
 * solveDaily は各シフトを順に解くだけなので、「前のシフトで節約しておけば通った」日も解なしと出る。
 * こちらは、各シフトの商品のどれを買うか（使わずに次へ取っておく買い方も含む）をすべて試し、
 * それぞれで手持ちだけを使った配置を探す。全シフトを通す買い方が1つでも見つかれば true。
 */
export function solveByAllPurchases(
  dailyId: string,
  restarts: number,
  iterations: number,
  dropRules: readonly BossModifierId[] = [],
): { solved: boolean; best: string[] } {
  const best: bigint[] = [];
  /**
   * 解けなかった状態。1日のうちは盤面を自由に組み直せるので、同じシフト・同じ手持ち・同じ予算なら一度だけ解けばよい
   * （ボーナス床の位置だけは前の盤面で変わりうるが、出る枚数は同じなので同じ状態とみなす）
   */
  const failed = new Set<string>();
  const keyOf = (state: RunState) => {
    const parts = problemFromState({ ...state, shop: [] }).pool.map((p) => p.partId);
    return `${state.shiftIndex}|${state.budget}|${parts.sort().join()}`;
  };
  const visit = (state: RunState): boolean => {
    if (state.phase === 'cleared') return true;
    if (state.phase !== 'building') return false;
    const target = BigInt(getCurrentShift(state).quota);
    const shift = state.shiftIndex;
    const key = keyOf(state);
    if (failed.has(key)) return false;
    for (let mask = 0; mask < 1 << state.shop.length; mask++) {
      let bought = state;
      let ok = true;
      for (let i = 0; i < state.shop.length && ok; i++) {
        if (!(mask & (1 << i))) continue;
        const r = buyOffer(bought, i);
        if (r.ok) bought = r.state;
        else ok = false;
      }
      if (!ok) continue;
      // 買い物は済ませたので、手持ちだけで組む
      const problem = { ...problemFromState({ ...bought, shop: [] }), budget: 0, rerollCost: [0] };
      const canEarn = problem.pool.some(
        (p) => p.partId === 'piggyBank' || p.partId === 'coinSorter',
      );
      const incomes = new Set<number>();
      for (const incomeWeight of canEarn ? [0, 2] : [0]) {
        for (let r = 1; r <= restarts; r++) {
          // 収入をねらうときは、ノルマに届いても最後まで探す
          const s = solveLayout(problem, {
            iterations,
            seed: r,
            incomeWeight,
            target: incomeWeight ? undefined : target,
          });
          if (s.score > (best[shift] ?? -1n)) best[shift] = s.score;
          if (s.score < target || incomes.has(s.income)) continue;
          incomes.add(s.income);
          const replayed = replayOps(bought, toOps(bought, problem, s.layout));
          if (!replayed.ok) throw new Error(`${dailyId}: 解を再生できない（${replayed.error}）`);
          const committed = commitShift(replayed.state);
          if (!('error' in committed) && visit(committed.state)) return true;
          if (!incomeWeight) break;
        }
      }
    }
    failed.add(key);
    return false;
  };
  const solved = visit(startDaily(dailyId, dropRules));
  return { solved, best: best.map(String) };
}
