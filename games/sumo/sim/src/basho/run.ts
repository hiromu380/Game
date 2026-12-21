/**
 * 本場所（15日）を進める
 *
 * - 関取は15番、幕下以下は7番
 * - 組み方: 序盤は番付の近い者どうし、終盤（関取は11日目から・幕下以下は2番目から）は同じ星どうし
 * - 同じ部屋どうしは当たらない。同じ相手とは1場所に1度だけ
 * - けがをしている力士は全休。場所中にけがをしたら、その日から休場
 * - 人数が奇数の段は、余った力士が下の段の上位と取る（下の段がその日に取らないときは、その日は取組なし）
 * - 幕下以下で、奇数のために1日休んだ力士は、14日目・千秋楽に残りの番を取る（makeUp）
 */
import { BOUTS, DIVISIONS } from '../balance/banzuke';
import { BOUT } from '../balance/bout';
import { GROWTH } from '../balance/growth';
import { MID_BASHO } from '../balance/injury';
import { KENSHO } from '../balance/money';
import { createPrng, deriveSeed, SEED } from '../core/prng';
import type { BoutResult, Division, Rank, Rikishi, Stance, Tactic, Title } from '../model/types';
import { divisionCounts, ranksOf } from '../banzuke/rank';
import { eastWinProbability, kimariteFor, tacticEdge } from './strength';
import { TACTIC } from '../balance/tactic';
import { TRAITS } from '../balance/traits';
import { fragilityOf, hasTrait, traitsOf } from '../career/traits';

export interface Record3 {
  wins: number;
  losses: number;
  absences: number;
}

export interface BashoOutcome {
  ranks: Map<number, Rank>;
  records: Map<number, Record3>;
  bouts: BoutResult[];
  /** 段ごとの優勝者 */
  yusho: Map<Division, number>;
  /** 場所中にけがをした力士 */
  injured: number[];
  /** 金星（平幕が横綱に勝った数） */
  kinboshi: Map<number, number>;
  /** 懸賞の手取り（円） */
  kenshoYen: Map<number, number>;
  /** 優勝決定戦に出た力士（同点が2人以上いた段だけ。勝ち抜きの順） */
  playoff: Map<Division, number[]>;
  /** 場所中にけがをした日 */
  injuredDay: Map<number, number>;
  /** 中日の後に再出場・途中出場した力士 */
  reentered: Set<number>;
  /** 最後の日に休場していた力士（stopAfterDay で止めたとき、その日の後に休んでいる力士） */
  absent: Set<number>;
}

export interface BashoOptions {
  /** 中日の後から出す力士（休場している自分の弟子） */
  reenter?: ReadonlySet<number>;
  /** 後半の構え（中日の後の取組から効く） */
  stance?: ReadonlyMap<number, Stance>;
  /** 大一番（勝ち越しをかけた最後の一番）の作戦。その一番の勝つ確率だけが動き、乱数の使い方は変わらない */
  tactic?: ReadonlyMap<number, Tactic>;
  /** この日の後で止める（中日の様子を見るため。結果は途中のもの） */
  stopAfterDay?: number;
}

/** 場所中のけがの確率（1番あたり） */
const BOUT_INJURY = 0.004;
/** 幕下以下がふだん取る最後の日（この後は、番の足りない力士だけが取る） */
const LOWER_LAST_DAY = 13;

export function runBasho(
  seed: number,
  bashoIndex: number,
  banzuke: readonly number[],
  titles: Record<number, Title>,
  byId: ReadonlyMap<number, Rikishi>,
  options: BashoOptions = {},
): BashoOutcome {
  const rng = createPrng(deriveSeed(seed, SEED.bout, bashoIndex));
  const condRng = createPrng(deriveSeed(seed, SEED.condition, bashoIndex));
  const ranks = ranksOf(banzuke, titles);
  const order = new Map(banzuke.map((id, i) => [id, i]));
  const records = new Map<number, Record3>();
  const condition = new Map<number, number>();
  const active = new Set<number>();
  for (const id of banzuke) {
    records.set(id, { wins: 0, losses: 0, absences: 0 });
    const r = byId.get(id)!;
    // けがを押して出る力士は調子が大きく落ちる
    const hurt = r.injury > 0 && r.playHurt;
    // 個性: 冷静なら上下が小さく、本場所に強い・稽古場横綱なら上下にずれる（乱数の使い方は変えない）
    const t = traitsOf(r);
    condition.set(
      id,
      condRng.range(-BOUT.conditionRange, BOUT.conditionRange) *
        (t.includes('calm') ? TRAITS.calm.conditionRange : 1) +
        (t.includes('bigStage') ? TRAITS.bigStage.condition : 0) +
        (t.includes('practiceChamp') ? TRAITS.practiceChamp.condition : 0) -
        (hurt ? GROWTH.playHurt.conditionPenalty : 0),
    );
    if (r.injury === 0 || hurt) active.add(id);
  }
  const met = new Map<number, Set<number>>();
  const hasMet = (a: number, b: number) => met.get(a)?.has(b) ?? false;
  const meet = (a: number, b: number) => {
    if (!met.has(a)) met.set(a, new Set());
    if (!met.has(b)) met.set(b, new Set());
    met.get(a)!.add(b);
    met.get(b)!.add(a);
  };
  const bouts: BoutResult[] = [];
  const injured: number[] = [];
  const injuredDay = new Map<number, number>();
  const reentered = new Set<number>();
  const kinboshi = new Map<number, number>();
  const kenshoYen = new Map<number, number>();
  const boutsOf = (id: number) => {
    const d = ranks.get(id)!.division;
    return d === 'makuuchi' || d === 'juryo' ? BOUTS.sekitori : BOUTS.lower;
  };
  const played = (id: number) => {
    const r = records.get(id)!;
    return r.wins + r.losses;
  };
  /** 勝ち越しをかけた最後の一番（7勝7敗・3勝3敗で迎えた番） */
  const isBig = (id: number) => {
    const r = records.get(id)!;
    return r.wins === r.losses && r.wins * 2 === boutsOf(id) - 1;
  };

  const counts = divisionCounts(banzuke.length);
  const groups: number[][] = [];
  let start = 0;
  for (const d of DIVISIONS) {
    groups.push(banzuke.slice(start, start + counts[d]));
    start += counts[d];
  }

  const playBout = (a: number, b: number, day: number) => {
    meet(a, b);
    // 番付が上の方を東にする
    const [east, west] = order.get(a)! < order.get(b)! ? [a, b] : [b, a];
    const re = byId.get(east)!;
    const rw = byId.get(west)!;
    // 大一番の作戦（その力士の最後の一番で、勝ち越しと負け越しの分かれ目のときだけ）
    const used = [east, west].find((id) => options.tactic?.has(id) && isBig(id));
    const tactic = used !== undefined ? options.tactic!.get(used)! : undefined;
    const edge =
      used === undefined
        ? 0
        : used === east
          ? tacticEdge(tactic!, re, rw)
          : -tacticEdge(tactic!, rw, re);
    const p = eastWinProbability(re, rw, condition.get(east)!, condition.get(west)!, edge);
    const winner = rng.chance(p) ? east : west;
    const loser = winner === east ? west : east;
    records.get(winner)!.wins++;
    records.get(loser)!.losses++;
    const rankE = ranks.get(east)!;
    const rankW = ranks.get(west)!;
    // 人気者の取組には懸賞が多く集まる
    const popular = hasTrait(re, 'popular') || hasTrait(rw, 'popular');
    const kensho =
      rankE.division === 'makuuchi'
        ? Math.round(
            Math.max(
              KENSHO.perBoutByTitle[rankE.title!],
              KENSHO.perBoutByTitle[rankW.title ?? 'M'],
            ) * (popular ? TRAITS.popular.kensho : 1),
          )
        : 0;
    if (kensho) kenshoYen.set(winner, (kenshoYen.get(winner) ?? 0) + kensho * KENSHO.toRikishi);
    const rankWinner = winner === east ? rankE : rankW;
    const rankLoser = winner === east ? rankW : rankE;
    if (rankWinner.title === 'M' && rankLoser.title === 'Y')
      kinboshi.set(winner, (kinboshi.get(winner) ?? 0) + 1);
    // 決まり手は乱数を1回使う（変化が決まったら、決まり手だけ差し替える）
    const kimarite = kimariteFor(
      byId.get(winner)!,
      byId.get(loser)!,
      winner === east ? p : 1 - p,
      rng,
    );
    bouts.push({
      day,
      eastId: east,
      westId: west,
      winnerId: winner,
      kimarite: tactic === 'henka' && winner === used ? TACTIC.henkaKimarite : kimarite,
      kensho,
      fusen: false,
      ...(used !== undefined ? { tactic, tacticBy: used } : {}),
    });
    // 場所中のけが（負けた側が少しだけ多い）
    for (const id of [loser, winner]) {
      const r = byId.get(id)!;
      const chance =
        (BOUT_INJURY + r.fatigue * GROWTH.injuryPerFatigue * 0.1) *
        fragilityOf(r) *
        (id === loser ? 1.5 : 1) *
        (r.injury > 0 ? GROWTH.playHurt.boutInjuryMultiplier : 1) *
        (reentered.has(id) ? MID_BASHO.boutInjuryMultiplier : 1) *
        (day > MID_BASHO.day && options.stance?.has(id)
          ? MID_BASHO.stance[options.stance.get(id)!].injury
          : 1);
      if (rng.chance(chance)) {
        active.delete(id);
        if (!injured.includes(id)) injured.push(id);
        injuredDay.set(id, day);
      }
    }
  };
  const canPlay = (id: number) => active.has(id) && played(id) < boutsOf(id);
  /**
   * 不戦勝: 関取の段の人数が休場で奇数になり、組む相手がいない日。
   * 休場している関取（まだ番数の残っている者）との割が組まれていたことにして、不戦勝・不戦敗にする
   */
  const fusen = (c: number, day: number) => {
    const absent = groups
      .slice(0, 2)
      .flat()
      .find(
        (id) =>
          !active.has(id) &&
          played(id) < boutsOf(id) &&
          byId.get(id)!.stableId !== byId.get(c)!.stableId &&
          !hasMet(c, id),
      );
    if (absent === undefined) return;
    meet(c, absent);
    records.get(c)!.wins++;
    records.get(absent)!.losses++;
    const [east, west] = order.get(c)! < order.get(absent)! ? [c, absent] : [absent, c];
    bouts.push({
      day,
      eastId: east,
      westId: west,
      winnerId: c,
      kimarite: 'fusen',
      kensho: 0,
      fusen: true,
    });
  };

  /**
   * 幕下以下で番の足りない力士どうしを組む。奇数なら、もう勝ち越し・負け越しの決まった力士
   * （いなければ番付の上の者）を1人外す。途中から出た力士の休んだ番は埋めない
   */
  const makeUp = (day: number) => {
    const today = new Set(bouts.filter((b) => b.day === day).flatMap((b) => [b.eastId, b.westId]));
    const pool = groups
      .slice(2)
      .flat()
      .filter((id) => canPlay(id) && !reentered.has(id) && !today.has(id));
    if (pool.length % 2 === 1) {
      const decided = pool.findIndex((id) => {
        const r = records.get(id)!;
        return Math.max(r.wins, r.losses) * 2 > boutsOf(id);
      });
      pool.splice(Math.max(0, decided), 1);
    }
    while (pool.length >= 2) {
      // 残りの多い部屋から先に組む（最後に同じ部屋どうしが余らないように）
      const inStable = (id: number) =>
        pool.filter((x) => byId.get(x)!.stableId === byId.get(id)!.stableId).length;
      const a = pool.reduce((best, id) => (inStable(id) > inStable(best) ? id : best));
      pool.splice(pool.indexOf(a), 1);
      const other = (b: number) => byId.get(b)!.stableId !== byId.get(a)!.stableId;
      const fresh = pool.findIndex((b) => other(b) && !hasMet(a, b));
      const i = fresh >= 0 ? fresh : pool.findIndex(other);
      if (i >= 0) playBout(a, pool.splice(i, 1)[0]!, day);
    }
  };

  const lastDay = Math.min(BOUTS.sekitori, options.stopAfterDay ?? BOUTS.sekitori);
  for (let day = 1; day <= lastDay; day++) {
    // 中日の後: 休場している力士を出す（前半の取組と乱数の使い方は変わらない）
    if (day === MID_BASHO.day + 1) {
      for (const id of options.reenter ?? []) {
        if (!records.has(id) || active.has(id) || played(id) >= boutsOf(id)) continue;
        active.add(id);
        reentered.add(id);
        condition.set(id, condition.get(id)! - MID_BASHO.conditionPenalty);
      }
      // 後半の構えで調子が動く
      for (const [id, s] of options.stance ?? []) {
        if (condition.has(id))
          condition.set(id, condition.get(id)! + MID_BASHO.stance[s].condition);
      }
    }
    let carry: number | null = null;
    groups.forEach((group, gi) => {
      const sekitori = gi <= 1;
      // 幕下以下は 15日のうち 7日だけ取る（1,3,5,7,9,11,13 日目）
      if (!sekitori && (day % 2 === 0 || day > LOWER_LAST_DAY)) {
        // 十両で余った力士は、幕下の上位（まだ7番取っていない者）と取る
        if (carry !== null && gi === 2) {
          const c = carry;
          const opp = group.find(
            (id) =>
              canPlay(id) && byId.get(id)!.stableId !== byId.get(c)!.stableId && !hasMet(c, id),
          );
          if (opp !== undefined) playBout(c, opp, day);
          else fusen(c, day);
        }
        carry = null;
        return;
      }
      const lowerRound = Math.floor(day / 2); // 0〜6
      const swiss = sekitori ? day >= 11 : lowerRound >= 1;
      let pool = group.filter(canPlay);
      if (carry !== null) pool = [carry, ...pool];
      carry = null;
      // 一番下の段で奇数なら、取った番数のいちばん多い者がその日は休み（番数が偏らないように）。
      // 同じ部屋ばかり休むと、後で残りの番を組めない（同じ部屋どうしは当たらない）ので、部屋も散らす
      if (gi === groups.length - 1 && pool.length % 2 === 1) {
        const stableOf = (id: number) => byId.get(id)!.stableId;
        const most = Math.max(...pool.map(played));
        const restedIn = (id: number) =>
          pool.filter((x) => played(x) < most && stableOf(x) === stableOf(id)).length;
        const rest = pool
          .filter((id) => played(id) === most)
          .sort((x, y) => restedIn(x) - restedIn(y) || order.get(y)! - order.get(x)!)[0]!;
        pool = pool.filter((id) => id !== rest);
      }
      if (swiss) {
        pool.sort(
          (a, b) => records.get(b)!.wins - records.get(a)!.wins || order.get(a)! - order.get(b)!,
        );
      }
      const paired = new Set<number>();
      const pairs: [number, number][] = [];
      const leftover: number[] = [];
      for (let i = 0; i < pool.length; i++) {
        const a = pool[i]!;
        if (paired.has(a)) continue;
        const ra = byId.get(a)!;
        // 条件に合う相手を近い順に探す。いなければ（終盤の組み合わせの詰まり）同じ部屋以外なら再戦も許す
        const find = (allowRematch: boolean) => {
          for (let j = i + 1; j < pool.length; j++) {
            const b = pool[j]!;
            if (paired.has(b) || byId.get(b)!.stableId === ra.stableId) continue;
            if (!allowRematch && hasMet(a, b)) continue;
            return b;
          }
          return null;
        };
        const partner = find(false) ?? find(true);
        if (partner === null) {
          leftover.push(a);
          continue;
        }
        paired.add(a);
        paired.add(partner);
        pairs.push([a, partner]);
      }
      // 余った者どうしが同じ部屋なら、組んだ取組と入れ替える（例: 段の一番下に同じ部屋の新弟子が並んだとき）
      // 同じ部屋どうしは当たらない。再戦はできるだけ避けるが、組めなければ許す（取組なしの日を作らない）
      const differentStable = (x: number, y: number) =>
        byId.get(x)!.stableId !== byId.get(y)!.stableId;
      const fresh = (x: number, y: number) => differentStable(x, y) && !hasMet(x, y);
      while (leftover.length >= 2) {
        const u = leftover.shift()!;
        let paired = false;
        for (const ok of [fresh, differentStable]) {
          const vi = leftover.findIndex((v) => ok(u, v));
          if (vi >= 0) {
            pairs.push([u, leftover.splice(vi, 1)[0]!]);
            paired = true;
            break;
          }
          const v = leftover[0]!;
          const k = pairs.findIndex(([x, y]) => (ok(u, x) && ok(v, y)) || (ok(u, y) && ok(v, x)));
          if (k < 0) continue;
          const [x, y] = pairs[k]!;
          leftover.shift();
          if (ok(u, x) && ok(v, y)) pairs.splice(k, 1, [u, x], [v, y]);
          else pairs.splice(k, 1, [u, y], [v, x]);
          paired = true;
          break;
        }
        // それでも組めなければ、u はこの日は取組なし（同じ部屋しか残っていない）
        void paired;
      }
      if (leftover.length === 1 && gi < groups.length - 1) carry = leftover[0]!;
      for (const [x, y] of pairs) playBout(x, y, day);
    });
    if (day > LOWER_LAST_DAY) makeUp(day);
  }

  // けがで出なかった番は休場（全休・途中休場・途中出場）。組む相手がいなかっただけの番は数えない
  const absent = new Set(banzuke.filter((id) => !active.has(id)));
  for (const id of banzuke) {
    const r = records.get(id)!;
    r.absences =
      active.has(id) && !reentered.has(id) ? 0 : Math.max(0, boutsOf(id) - r.wins - r.losses);
  }
  if (lastDay < BOUTS.sekitori) {
    // 途中で止めたとき: 休場はその日までに出なかった番だけ（残りの日の番は数えない）
    for (const id of banzuke) records.get(id)!.absences = 0;
  }

  // 優勝（同点は決定戦。番付の上の者から順に勝ち抜き）
  const yusho = new Map<Division, number>();
  const playoff = new Map<Division, number[]>();
  DIVISIONS.forEach((d, gi) => {
    const group = groups[gi]!;
    if (group.length === 0) return;
    const best = Math.max(...group.map((id) => records.get(id)!.wins));
    const tied = group.filter((id) => records.get(id)!.wins === best);
    if (tied.length > 1) playoff.set(d, tied);
    let champ = tied[0]!;
    for (const challenger of tied.slice(1)) {
      const p = eastWinProbability(
        byId.get(champ)!,
        byId.get(challenger)!,
        condition.get(champ)!,
        condition.get(challenger)!,
      );
      if (!rng.chance(p)) champ = challenger;
    }
    yusho.set(d, champ);
  });

  return {
    ranks,
    records,
    bouts,
    yusho,
    injured,
    kinboshi,
    kenshoYen,
    playoff,
    injuredDay,
    reentered,
    absent,
  };
}
