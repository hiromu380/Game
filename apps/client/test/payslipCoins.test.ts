import { describe, expect, it } from 'vitest';
import { EFFECTS_CONFIG } from '../src/config/effects';
import {
  coinArc,
  planPayslipCoins,
  rememberCoinSource,
  takeCoinSource,
} from '../src/state/payslipCoins';

const C = EFFECTS_CONFIG.payslipCoins;

describe('planPayslipCoins', () => {
  it('増えていなければ飛ばさない', () => {
    expect(planPayslipCoins(10, 10, 0)).toBeNull();
    expect(planPayslipCoins(10, 4, 0)).toBeNull();
  });

  it('額が大きいほど枚数が増え、上限で止まる', () => {
    const small = planPayslipCoins(0, 4, 0)!;
    const mid = planPayslipCoins(0, 40, 0)!;
    const huge = planPayslipCoins(0, 1_000_000, 0)!;
    expect(small.landAt.length).toBeGreaterThanOrEqual(C.minCoins);
    expect(mid.landAt.length).toBeGreaterThan(small.landAt.length);
    expect(huge.landAt.length).toBe(C.maxCoins);
  });

  it('1円しか増えなければ1枚（額より多くは飛ばさない）', () => {
    expect(planPayslipCoins(5, 6, 0)!.landAt).toHaveLength(1);
  });

  it('着くたびに予算が増え、最後の1枚で新しい予算ちょうどになる', () => {
    const plan = planPayslipCoins(7, 30, 100)!;
    expect(plan.departAt[0]).toBe(100);
    expect(plan.landAt[0]).toBe(100 + C.flightMs);
    for (let i = 1; i < plan.budgetAfter.length; i++) {
      expect(plan.budgetAfter[i]!).toBeGreaterThanOrEqual(plan.budgetAfter[i - 1]!);
      expect(plan.landAt[i]! - plan.landAt[i - 1]!).toBe(C.staggerMs);
    }
    expect(plan.budgetAfter.at(-1)).toBe(30);
  });
});

describe('coinArc', () => {
  it('始点から終点まで、上にふくらむ弧を描く', () => {
    const points = coinArc({ x: 0, y: 100 }, { x: 200, y: 0 }, 50, 8);
    expect(points[0]).toEqual({ x: 0, y: 100 });
    expect(points.at(-1)).toEqual({ x: 200, y: 0 });
    expect(Math.min(...points.map((p) => p.y))).toBeLessThan(0);
  });
});

describe('給料明細の位置', () => {
  const rect = { left: 100, top: 200, width: 40, height: 20 } as DOMRect;

  it('覚えた位置を一度だけ取り出せる', () => {
    rememberCoinSource(rect, 1000);
    expect(takeCoinSource(1100)).toEqual({ x: 120, y: 210 });
    expect(takeCoinSource(1100)).toBeNull();
  });

  it('古すぎる位置・大きさのない要素は使わない', () => {
    rememberCoinSource(rect, 0);
    expect(takeCoinSource(C.sourceMaxAgeMs + 1)).toBeNull();
    rememberCoinSource({ left: 5, top: 5, width: 0, height: 0 } as DOMRect, 0);
    expect(takeCoinSource(0)).toBeNull();
  });
});
