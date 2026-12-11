/**
 * 「連鎖が途切れた理由」の集計（描画に依存しない純粋なロジック）
 *
 * events の消滅（vanish）と打ち切り（halt）から、どこで・なぜ信号が消えたかをまとめる。
 * 盤面外で消えた信号は、盤面の端のマスに寄せて表示する。
 */
import type { Board, HaltReason, SimEvent, VanishReason } from '@chain-factory/sim';

/**
 * 途切れた理由。sim の消滅理由に、表示だけの「蓄電中」を足したもの
 * （蓄電池は1本目を溜めるだけで送らない。2本目が来ないまま終わると、信号は消えずに溜まったまま止まる）
 */
export type BreakReason = VanishReason | 'charged';

/** 盤面に表示する「途切れた場所」 */
export interface BreakMarker {
  x: number;
  y: number;
  reason: BreakReason;
  /** 同じマス・同じ理由で消えた信号の数 */
  count: number;
}

export interface BreakSummary {
  markers: BreakMarker[];
  /** 理由ごとの件数（蓄電中は、溜まったまま終わった蓄電池の数） */
  counts: Partial<Record<BreakReason, number>>;
  /** 上限で打ち切った場合の理由（なければ null） */
  haltReason: HaltReason | null;
  /** 打ち切ったときに残っていた信号の数 */
  haltedSignals: number;
}

export function summarizeBreaks(events: SimEvent[], board: Board): BreakSummary {
  const markers = new Map<string, BreakMarker>();
  const counts: BreakSummary['counts'] = {};
  let haltedSignals = 0;
  let haltReason: HaltReason | null = null;
  /** 蓄電池のマスごとの発動回数（奇数なら溜まったまま。溜める・送るを交互にくり返すため） */
  const batteries = new Map<string, { x: number; y: number; count: number }>();

  for (const e of events) {
    if (e.type === 'activate' && e.partId === 'battery') {
      const key = `${e.x},${e.y}`;
      const battery = batteries.get(key);
      if (battery) battery.count++;
      else batteries.set(key, { x: e.x, y: e.y, count: 1 });
      continue;
    }
    if (e.type === 'halt') {
      haltReason = e.reason;
      haltedSignals = e.remainingSignals;
      continue;
    }
    if (e.type !== 'vanish') continue;
    counts[e.reason] = (counts[e.reason] ?? 0) + 1;

    // 盤面外は、いちばん近い端のマスに寄せる
    const x = Math.min(Math.max(e.x, 0), board.width - 1);
    const y = Math.min(Math.max(e.y, 0), board.height - 1);
    const key = `${x},${y},${e.reason}`;
    const marker = markers.get(key);
    if (marker) marker.count++;
    else markers.set(key, { x, y, reason: e.reason, count: 1 });
  }
  for (const battery of batteries.values()) {
    if (battery.count % 2 === 0) continue;
    counts.charged = (counts.charged ?? 0) + 1;
    markers.set(`${battery.x},${battery.y},charged`, {
      x: battery.x,
      y: battery.y,
      reason: 'charged',
      count: 1,
    });
  }
  return { markers: [...markers.values()], counts, haltReason, haltedSignals };
}

/** パーツごと（マスごと）の発動回数（デバッグ表示用） */
export function countActivations(
  events: SimEvent[],
): Map<string, { partId: string; count: number }> {
  const result = new Map<string, { partId: string; count: number }>();
  for (const e of events) {
    if (e.type !== 'activate') continue;
    const key = `${e.x},${e.y}`;
    const entry = result.get(key);
    if (entry) entry.count++;
    else result.set(key, { partId: e.partId, count: 1 });
  }
  return result;
}
