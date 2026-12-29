/**
 * デイリーが「誰にも解けない日」になっていないかを調べる CLI
 *
 * 使い方: pnpm --filter @chain-factory/balance solve:daily --from 2026-12-21 --days 60
 *   --restarts 6       ノルマに届かないとき、乱数を変えてやり直す回数
 *   --iterations 12000 1回の探索で試す組み立ての数
 *   --deep on          解なしの「部品不足」の日は、買い方を全通り試す（1日あたり数十秒かかる）
 *   --rules x,y        「今日の特殊ルール」の候補を指定して試す（調整案の計測用。省略時はゲームの設定のまま）
 *   --ids a,b          日付を直接指定する
 */
import { cpus } from 'node:os';
import { Worker } from 'node:worker_threads';
import type { DailyResult } from './dailySolver';

function arg(key: string, fallback: string): string {
  const i = process.argv.indexOf(`--${key}`);
  return i >= 0 ? (process.argv[i + 1] ?? fallback) : fallback;
}

const from = arg('from', new Date().toISOString().slice(0, 10));
const days = Number(arg('days', '60'));
const restarts = Number(arg('restarts', '6'));
const iterations = Number(arg('iterations', '12000'));
const deep = arg('deep', 'off') === 'on';
const ruleList = arg('rules', '').split(',').filter(Boolean);
const rules = ruleList.length > 0 ? ruleList : undefined;
const start = Date.parse(`${from}T00:00:00Z`);
const listed = arg('ids', '');
const ids = listed
  ? listed.split(',')
  : Array.from({ length: days }, (_, i) =>
      new Date(start + i * 86_400_000).toISOString().slice(0, 10),
    );

const count = Math.min(cpus().length, ids.length);
const results: DailyResult[] = [];
await Promise.all(
  Array.from(
    { length: count },
    (_, w) =>
      new Promise<void>((resolve, reject) => {
        // TypeScript のまま動かすため、ワーカーの中で tsx を登録してから読み込む（../parallel.ts と同じ）
        const url = new URL('./worker.ts', import.meta.url).href;
        const worker = new Worker(
          `import('tsx/esm/api').then(({ register }) => { register(); return import(${JSON.stringify(url)}); });`,
          {
            eval: true,
            workerData: {
              ids: ids.filter((_, i) => i % count === w),
              restarts,
              iterations,
              deep,
              rules,
            },
          },
        );
        worker.on('message', (r: DailyResult) => results.push(r));
        worker.on('error', reject);
        worker.on('exit', () => resolve());
      }),
  ),
);
results.sort((a, b) => a.dailyId.localeCompare(b.dailyId));

for (const r of results) {
  if (r.cleared === r.quotas.length) continue;
  console.log(
    `${r.dailyId}  シフト${r.cleared + 1}で解なし  最大 ${r.best.at(-1)} / ノルマ ${r.quotas[r.cleared]}  特殊:${r.rule} 夜:${r.boss}${r.exhaustive ? '（買い方は全通り試した）' : ''}`,
  );
}
const at = (n: number) => results.filter((r) => r.cleared === n).length;
console.log(
  `${results.length}日中  全クリア可 ${at(3)}  解なし: シフト1 ${at(0)} / シフト2 ${at(1)} / シフト3 ${at(2)}`,
);
