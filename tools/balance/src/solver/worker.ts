/** 並列実行用のワーカー: 担当する日のデイリーを解いて結果を返す */
import { parentPort, workerData } from 'node:worker_threads';
import type { BossModifierId } from '@chain-factory/sim';
import { solveByAllPurchases, solveDaily } from './dailySolver';

const job = workerData as {
  ids: string[];
  restarts: number;
  iterations: number;
  deep: boolean;
  dropRules: BossModifierId[];
};
for (const id of job.ids) {
  let result = solveDaily(id, job.restarts, job.iterations, job.dropRules);
  // 解なしと出た日のうち、買い方を全通り試せる日は、そこまで試してから判定する
  if (job.deep && result.cleared < result.quotas.length && result.rule === 'partShortage') {
    const deep = solveByAllPurchases(id, job.restarts, job.iterations, job.dropRules);
    result = {
      ...result,
      exhaustive: true,
      best: deep.best,
      cleared: deep.solved ? result.quotas.length : deep.best.length - 1,
    };
  }
  parentPort!.postMessage(result);
}
