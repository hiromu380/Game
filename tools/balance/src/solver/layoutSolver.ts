/**
 * 配置ソルバー: 「この手持ち・この予算・この品揃えで、最大いくつ出荷できるか」を焼きなまし法で探す
 *
 * ボット（bots/）は1手ずつ良くなる手しか打てないので、「分けてから両方育てる」「遠回りして2回通す」のような
 * 途中で点が下がる組み立てを見つけられない。ボットが失敗したときに、本当に解けない条件なのか、
 * ボットが見つけられないだけなのかを切り分けるために使う。
 *
 * - 買い物・リロール・置く場所・向きを同時に動かす（何回目のリロールの商品まで使うかも含めて予算内に収める）
 * - ポンコツロボは使わない（結果がシードに左右されず、見つけた解が本番でも必ず通るように）
 * - 見つけた解は toOps で操作ログに直せる（サーバーと同じ replayOps で確かめる）
 * - 見つからなかったことは「解けない」証明にはならない（探索の回数を増やして確かめる）
 */
import {
  createPrng,
  getCurrentEconomy,
  getCurrentFloor,
  getCurrentRules,
  getRerollCost,
  isCellBlocked,
  rerollShop,
  simulate,
  type Board,
  type Dir4,
  type FloorLayer,
  type PartId,
  type RuleSet,
  type RunOp,
  type RunState,
} from '@chain-factory/sim';

/** 使えるパーツ1つ（手持ち、またはショップの商品） */
export interface PoolItem {
  partId: PartId;
  /** 手持ちなら 0 */
  price: number;
  /** 何回リロールした後の商品か（手持ち・最初の品揃えは 0） */
  shop: number;
  /** ショップの何番目か（手持ちは null） */
  offerIndex: number | null;
}

export interface Problem {
  width: number;
  height: number;
  floor: FloorLayer;
  rules: RuleSet;
  /** 置けるマス */
  freeCells: number[];
  pool: PoolItem[];
  budget: number;
  /** rerollCost[n] = n 回リロールするまでにかかる合計 */
  rerollCost: number[];
}

/** 解: pool[i] を cell（-1 は使わない）に dir 向きで置く */
export interface Layout {
  cell: number[];
  dir: Dir4[];
}

export interface Solution {
  layout: Layout;
  score: bigint;
  cost: number;
  chainCount: number;
  income: number;
}

export interface SolveOptions {
  iterations: number;
  seed: number;
  /** この出荷量に届いたら打ち切る（省略時は最後まで探す） */
  target?: bigint;
  /** 次のシフトの予算（収入）を1円増やすことを、出荷量の桁いくつ分とみなすか（既定 0。収入を優先して探すとき） */
  incomeWeight?: number;
  /** 使わないパーツ（そのパーツの価値を測るとき） */
  ban?: ReadonlySet<PartId>;
}

const DIRECTIONLESS = new Set<PartId>(['barrel', 'dock', 'reflector', 'oiler']);

/** いまのシフトの状態から問題を作る（盤面に置いてあるパーツも、手持ちに戻したものとして扱う） */
export function problemFromState(state: RunState): Problem {
  const pool: PoolItem[] = [];
  const own = (partId: PartId) => pool.push({ partId, price: 0, shop: 0, offerIndex: null });
  for (const [id, n] of Object.entries(state.inventory)) {
    for (let i = 0; i < (n ?? 0); i++) own(id as PartId);
  }
  for (const part of state.board.cells) if (part) own(part.id);

  const rerollCost = [0];
  let current = state;
  let spent = 0;
  const minPrice = Math.min(...Object.values(getCurrentEconomy(state).prices).filter((p) => p > 0));
  for (;;) {
    const shop = rerollCost.length - 1;
    current.shop.forEach((offer, offerIndex) => {
      if (!offer.sold) pool.push({ partId: offer.partId, price: offer.price, shop, offerIndex });
    });
    const cost = getRerollCost(current);
    if (cost === null || spent + cost + minPrice > state.budget) break;
    // 何を買ったかは次の品揃えに影響しないので、買わずに引き直した品揃えをそのまま使える
    const next = rerollShop(current);
    if (!next.ok) break;
    current = next.state;
    spent += cost;
    rerollCost.push(spent);
  }

  const { width, height } = state.board;
  const freeCells = Array.from({ length: width * height }, (_, i) => i).filter(
    (i) => !isCellBlocked(state, i),
  );
  return {
    width,
    height,
    floor: getCurrentFloor(state),
    rules: getCurrentRules(state),
    freeCells,
    pool: pool.filter((p) => p.partId !== 'junkbot'),
    budget: state.budget,
    rerollCost,
  };
}

/** 解にかかるお金（買った値段 ＋ そこまでのリロール代） */
export function layoutCost(problem: Problem, layout: Layout): number {
  let price = 0;
  let shop = 0;
  problem.pool.forEach((item, i) => {
    if (layout.cell[i]! < 0) return;
    price += item.price;
    shop = Math.max(shop, item.shop);
  });
  return price + problem.rerollCost[shop]!;
}

export function layoutToBoard(problem: Problem, layout: Layout): Board {
  const cells: Board['cells'] = new Array(problem.width * problem.height).fill(null);
  problem.pool.forEach((item, i) => {
    const c = layout.cell[i]!;
    if (c >= 0) cells[c] = { id: item.partId, dir: layout.dir[i]! };
  });
  return { width: problem.width, height: problem.height, cells };
}

interface Evaluated {
  energy: number;
  score: bigint;
  cost: number;
  chainCount: number;
  income: number;
  /** 信号が空きマスで消えた場所（次に何か置くと効く場所） */
  lost: number[];
}

/**
 * 評価: 出荷量の桁を主に見て、育った値・空振りした信号を少しだけ足す
 * （出荷口に届く前の盤面にも差を付けて、探索が進む向きを作る）
 */
function evaluateLayout(problem: Problem, layout: Layout, incomeWeight: number): Evaluated {
  const cost = layoutCost(problem, layout);
  const result = simulate({
    board: layoutToBoard(problem, layout),
    floor: problem.floor,
    seed: 1,
    rules: problem.rules,
  });
  const lost: number[] = [];
  for (const e of result.events) {
    if (e.type === 'vanish' && e.reason === 'emptyCell') lost.push(e.y * problem.width + e.x);
  }
  const energy =
    Math.log2(1 + Number(result.score)) +
    0.25 * Math.log2(1 + Number(result.stats.maxValue)) +
    0.02 * Math.min(20, result.stats.chainCount) +
    incomeWeight * result.income -
    0.01 * cost;
  return {
    energy,
    score: result.score,
    cost,
    chainCount: result.stats.chainCount,
    income: result.income,
    lost,
  };
}

/** 焼きなまし法で、出荷量がいちばん多い組み立てを探す */
export function solveLayout(problem: Problem, options: SolveOptions): Solution {
  const rng = createPrng(options.seed);
  const rand = () => rng.nextInt(1 << 30) / (1 << 30);
  const pick = <T>(list: readonly T[]): T => list[rng.nextInt(list.length)]!;
  const { pool, freeCells } = problem;
  const incomeWeight = options.incomeWeight ?? 0;
  const usable = pool.flatMap((p, i) => (options.ban?.has(p.partId) ? [] : [i]));

  let layout: Layout = {
    cell: pool.map(() => -1),
    dir: pool.map(() => 0 as Dir4),
  };
  const switchIndex = pool.findIndex((p) => p.partId === 'switch');
  if (switchIndex < 0 || freeCells.length === 0) {
    return { layout, score: 0n, cost: 0, chainCount: 0, income: 0 };
  }
  layout.cell[switchIndex] = pick(freeCells);
  layout.dir[switchIndex] = rng.nextInt(4) as Dir4;

  let current = evaluateLayout(problem, layout, incomeWeight);
  let best: Solution = { layout, ...current };
  const T0 = 1.2;
  const T1 = 0.04;

  for (let iter = 0; iter < options.iterations; iter++) {
    const next: Layout = { cell: [...layout.cell], dir: [...layout.dir] };
    const on = usable.filter((i) => next.cell[i]! >= 0);
    const off = usable.filter((i) => next.cell[i]! < 0);
    const occupant = new Map(on.map((i) => [next.cell[i]!, i]));
    // 半分は「信号が空振りしたマス」を狙う（連鎖の先に足す）。残りは好きな場所
    const targetCell = () => {
      const lost = current.lost.filter((c) => freeCells.includes(c));
      return lost.length > 0 && rand() < 0.6 ? pick(lost) : pick(freeCells);
    };
    const turn = (i: number) => {
      if (!DIRECTIONLESS.has(pool[i]!.partId)) next.dir[i] = rng.nextInt(4) as Dir4;
    };
    const roll = rand();
    if (roll < 0.22 && on.length > 1) {
      const i = pick(on);
      turn(i);
    } else if (roll < 0.5 && off.length > 0) {
      // 新しく置く。ふさがっていたら入れ替える
      const i = pick(off);
      const c = targetCell();
      const there = occupant.get(c);
      if (there === switchIndex) continue;
      if (there !== undefined) next.cell[there] = -1;
      next.cell[i] = c;
      next.dir[i] = there !== undefined ? next.dir[there]! : (rng.nextInt(4) as Dir4);
      if (there === undefined || rand() < 0.3) turn(i);
    } else if (roll < 0.78) {
      // 動かす。ふさがっていたら場所を交換する
      const i = pick(on);
      const c = targetCell();
      const there = occupant.get(c);
      if (there !== undefined) next.cell[there] = next.cell[i]!;
      next.cell[i] = c;
      if (rand() < 0.5) turn(i);
    } else if (roll < 0.9) {
      const i = pick(on);
      if (i === switchIndex) continue;
      next.cell[i] = -1;
    } else {
      // 割り込ませる: 置いてあるパーツを、そのパーツの隣へずらして、空いた場所に新しいパーツを置く
      if (off.length === 0) continue;
      const moved = pick(on);
      if (moved === switchIndex) continue;
      const from = next.cell[moved]!;
      const d = rng.nextInt(4) as Dir4;
      const x = (from % problem.width) + [0, 1, 0, -1][d]!;
      const y = Math.floor(from / problem.width) + [-1, 0, 1, 0][d]!;
      if (x < 0 || y < 0 || x >= problem.width || y >= problem.height) continue;
      const to = y * problem.width + x;
      if (occupant.has(to) || !freeCells.includes(to)) continue;
      const i = pick(off);
      next.cell[moved] = to;
      next.cell[i] = from;
      next.dir[i] = d;
    }
    if (layoutCost(problem, next) > problem.budget) continue;

    const evaluated = evaluateLayout(problem, next, incomeWeight);
    const t = T0 * (T1 / T0) ** (iter / options.iterations);
    const delta = evaluated.energy - current.energy;
    if (delta < 0 && rand() >= Math.exp(delta / t)) continue;
    layout = next;
    current = evaluated;
    if (
      evaluated.score > best.score ||
      (evaluated.score === best.score && evaluated.cost < best.cost)
    ) {
      best = { layout, ...evaluated };
      if (options.target !== undefined && best.score >= options.target) return best;
    }
  }
  return best;
}

/** 解を操作ログに直す（盤面をいったん片付け → 買い物とリロール → 配置。replayOps で再生できる） */
export function toOps(state: RunState, problem: Problem, layout: Layout): RunOp[] {
  const ops: RunOp[] = [];
  const { width } = state.board;
  state.board.cells.forEach((part, c) => {
    if (part) ops.push({ op: 'return', x: c % width, y: Math.floor(c / width) });
  });
  const bought = problem.pool.filter((p, i) => layout.cell[i]! >= 0 && p.offerIndex !== null);
  const lastShop = Math.max(0, ...bought.map((p) => p.shop));
  for (let shop = 0; shop <= lastShop; shop++) {
    if (shop > 0) ops.push({ op: 'reroll' });
    for (const p of bought) {
      if (p.shop === shop) ops.push({ op: 'buy', offerIndex: p.offerIndex! });
    }
  }
  problem.pool.forEach((p, i) => {
    const c = layout.cell[i]!;
    if (c < 0) return;
    const dir = layout.dir[i]!;
    ops.push({ op: 'place', partId: p.partId, x: c % width, y: Math.floor(c / width), dir });
  });
  return ops;
}
