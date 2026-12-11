/**
 * 給料の硬貨: シフトの始まりに予算が増えたとき、給料明細の合計から画面上部の予算へ硬貨を飛ばす計画
 *
 * 給料明細（ui/PlaybackPanel.tsx）は次のシフトに進むと消えるので、消える直前の位置をここに覚えておき、
 * 予算の表示（ui/Hud.tsx）が飛び立つ位置として使う。枚数・着く時刻・着くたびの予算の値は純粋関数で決める。
 * 長さ・枚数は config/effects.ts の payslipCoins
 */
import { EFFECTS_CONFIG } from '../config/effects';

interface Point {
  x: number;
  y: number;
}

let source: (Point & { at: number }) | null = null;

/** 給料明細の合計の位置（画面の座標）を覚える。大きさのない要素（非表示）は無視する */
export function rememberCoinSource(rect: DOMRect, now: number): void {
  if (rect.width === 0 && rect.height === 0) return;
  source = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, at: now };
}

/** 覚えている位置を取り出す（一度きり）。古すぎるときは null */
export function takeCoinSource(now: number): Point | null {
  const s = source;
  source = null;
  if (!s || now - s.at > EFFECTS_CONFIG.payslipCoins.sourceMaxAgeMs) return null;
  return { x: s.x, y: s.y };
}

export interface CoinPlan {
  /** 各硬貨が飛び立つ時刻（シフトが変わってからのミリ秒） */
  departAt: number[];
  /** 各硬貨が着く時刻 */
  landAt: number[];
  /** 各硬貨が着いた直後に表示する予算（最後の1枚で新しい予算ちょうどになる） */
  budgetAfter: number[];
}

/**
 * 予算が from から to に増えたときの硬貨の計画。増えていなければ null
 * 枚数は増えた額の桁に応じて増やす（2倍になるごとに1枚。上限あり）
 */
export function planPayslipCoins(from: number, to: number, startDelayMs: number): CoinPlan | null {
  const delta = to - from;
  if (delta <= 0) return null;
  const c = EFFECTS_CONFIG.payslipCoins;
  const count = Math.min(
    c.maxCoins,
    Math.max(c.minCoins, c.minCoins + Math.floor(Math.log2(delta))),
    delta,
  );
  const departAt: number[] = [];
  const landAt: number[] = [];
  const budgetAfter: number[] = [];
  for (let i = 0; i < count; i++) {
    departAt.push(startDelayMs + i * c.staggerMs);
    landAt.push(startDelayMs + i * c.staggerMs + c.flightMs);
    // 額を枚数で分け、着くたびに予算を増やす（整数。端数は後ろの硬貨に寄せる）
    budgetAfter.push(from + Math.floor((delta * (i + 1)) / count));
  }
  return { departAt, landAt, budgetAfter };
}

/** 2点を結ぶ弧（上にふくらむ2次ベジェ曲線）を steps 等分した点 */
export function coinArc(from: Point, to: Point, arcPx: number, steps: number): Point[] {
  const control = { x: (from.x + to.x) / 2, y: Math.min(from.y, to.y) - arcPx };
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    points.push({
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    });
  }
  return points;
}
