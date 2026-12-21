/**
 * パーツの価値を、配置ソルバーで測る
 *
 * 使い方: pnpm --filter @chain-factory/balance solve:parts --budget 40
 * 好きなパーツを好きなだけ（同じものは copies 個まで）基準価格で買えるとして、いちばん出荷できる組み立てを探す。
 * - 「使用」= 上位の解に入っていた数の平均
 * - 「禁止すると」= そのパーツを使わずに探したときの最高出荷量 ÷ 何も禁止しないときの最高出荷量
 * 焼きなまし法の結果なので、95%〜105% くらいの差は誤差とみなす
 */
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { BALANCE, createRuleSet, emptyFloor, PART_IDS, type PartId } from '@chain-factory/sim';
import { solveLayout, type PoolItem, type Problem } from './layoutSolver';

interface Job {
  ban: PartId | null;
  seed: number;
}
interface JobResult extends Job {
  score: number;
  chain: number;
  used: PartId[];
}
interface Setting {
  budget: number;
  copies: number;
  iterations: number;
}

function catalogueProblem({ budget, copies }: Setting): Problem {
  const { width, height } = BALANCE.board;
  const pool: PoolItem[] = [{ partId: 'switch', price: 0, shop: 0, offerIndex: null }];
  for (const partId of PART_IDS) {
    if (partId === 'switch' || partId === 'junkbot') continue;
    for (let i = 0; i < copies; i++) {
      pool.push({ partId, price: BALANCE.parts[partId].price, shop: 0, offerIndex: null });
    }
  }
  return {
    width,
    height,
    floor: emptyFloor(width * height),
    rules: createRuleSet(),
    freeCells: Array.from({ length: width * height }, (_, i) => i),
    pool,
    budget,
    rerollCost: [0],
  };
}

function run(job: Job, setting: Setting): JobResult {
  const problem = catalogueProblem(setting);
  const s = solveLayout(problem, {
    iterations: setting.iterations,
    seed: job.seed,
    ban: job.ban ? new Set([job.ban]) : undefined,
  });
  return {
    ...job,
    score: Number(s.score),
    chain: s.chainCount,
    used: problem.pool.flatMap((p, i) => (s.layout.cell[i]! >= 0 ? [p.partId] : [])),
  };
}

async function main() {
  const arg = (key: string, fallback: number) => {
    const i = process.argv.indexOf(`--${key}`);
    return i >= 0 ? Number(process.argv[i + 1]) : fallback;
  };
  const setting = {
    budget: arg('budget', 40),
    copies: arg('copies', 4),
    iterations: arg('iterations', 30_000),
  };
  const restarts = arg('restarts', 8);
  const parts = PART_IDS.filter((id) => !['switch', 'junkbot', 'dock'].includes(id));
  const jobs: Job[] = [];
  for (let seed = 1; seed <= restarts; seed++) {
    for (const ban of [null, null, null, ...parts]) {
      // 何も禁止しない場合は基準になるので、3倍の回数を探す
      jobs.push({ ban, seed: jobs.length + 1 });
    }
  }
  const count = cpus().length;
  const results: JobResult[] = [];
  await Promise.all(
    Array.from(
      { length: count },
      (_, w) =>
        new Promise<void>((resolve, reject) => {
          const worker = new Worker(
            `import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(import.meta.url)}); });`,
            { eval: true, workerData: { jobs: jobs.filter((_, i) => i % count === w), setting } },
          );
          worker.on('message', (r: JobResult) => results.push(r));
          worker.on('error', reject);
          worker.on('exit', () => resolve());
        }),
    ),
  );

  const free = results.filter((r) => !r.ban).sort((a, b) => b.score - a.score);
  // どの探索で見つけた解でも、そのパーツを使っていなければ「禁止したとき」の解としても使える
  const top = [...results].sort((a, b) => b.score - a.score);
  const best = top[0]!;
  console.log(
    `予算 ${setting.budget}円  最高 ${best.score.toLocaleString('en-US')}（${best.chain} 連鎖）`,
  );
  console.log(`  ${tally(best.used)}`);
  console.log(
    `  何も禁止しない探索の最高 ${free
      .map((r) => r.score)
      .slice(0, 5)
      .join(' / ')}`,
  );
  const topFew = top.slice(0, 10);
  const rows = parts.map((id) => ({
    id,
    use: topFew.reduce((n, r) => n + r.used.filter((u) => u === id).length, 0) / topFew.length,
    without: (top.find((r) => !r.used.includes(id))?.score ?? 0) / best.score,
  }));
  rows.sort((a, b) => a.without - b.without || b.use - a.use);
  for (const r of rows) {
    console.log(
      `${r.id.padEnd(11)} 使用 ${r.use.toFixed(1)}  禁止すると ${(r.without * 100).toFixed(0)}%`,
    );
  }
}

function tally(used: PartId[]): string {
  const n = new Map<PartId, number>();
  for (const id of used) n.set(id, (n.get(id) ?? 0) + 1);
  return [...n]
    .sort((a, b) => b[1] - a[1])
    .map(([id, c]) => `${id}×${c}`)
    .join(' ');
}

const data = workerData as { jobs?: Job[]; setting: Setting } | null;
if (isMainThread) await main();
else for (const job of data!.jobs!) parentPort!.postMessage(run(job, data!.setting));
