/**
 * 本番の結果パネルに出す「次のシフトの予算」の内訳（残予算 + 報酬 + 収入 + 支給 = 次の予算）
 * sim の commitShift / enterShift と同じ足し算を、結果の表示用に分けて取り出す。
 * 合計が次のランの予算と合わないとき（sim 側の計算が変わったなど）は null を返し、内訳を出さない
 */
import { getCurrentShift, type RunState } from '@chain-factory/sim';

export interface Payslip {
  /** 前のシフトの残予算 */
  leftover: number;
  /** ノルマ達成の報酬（今日の出来事の補正込み） */
  reward: number;
  /** 経済系パーツの収入 */
  income: number;
  /** 次のシフトの支給額 */
  allowance: number;
  /** 次のシフトの予算 */
  total: number;
}

export function payslip(run: RunState, nextRun: RunState, income: number): Payslip | null {
  if (nextRun.phase !== 'building' || nextRun.shiftIndex !== run.shiftIndex + 1) return null;
  const allowance = nextRun.config.shifts[nextRun.shiftIndex]?.budget;
  if (allowance === undefined) return null;
  const slip: Payslip = {
    leftover: run.budget,
    reward: getCurrentShift(run).clearReward,
    income,
    allowance,
    total: nextRun.budget,
  };
  const sum = slip.leftover + slip.reward + slip.income + slip.allowance;
  return sum === slip.total ? slip : null;
}
