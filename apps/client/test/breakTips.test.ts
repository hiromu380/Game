import { describe, expect, it } from 'vitest';
import { chooseBreakTip } from '../src/playback/breakTips';

describe('途切れた理由からの案内', () => {
  it('いちばん多い理由を選び、同じ件数なら直しやすい順にする', () => {
    const all = new Set(['conveyor', 'reflector'] as const);
    expect(chooseBreakTip({ exhausted: 1, outOfBoard: 3 }, all)).toBe(
      'breakTip.outOfBoard.reflector',
    );
    expect(chooseBreakTip({ outOfBoard: 2, emptyCell: 2 }, all)).toBe(
      'breakTip.emptyCell.conveyor',
    );
  });

  it('手に入らないパーツは勧めない', () => {
    expect(chooseBreakTip({ exhausted: 2 }, new Set(['rebooter'] as const))).toBe(
      'breakTip.exhausted.rebooter',
    );
    expect(chooseBreakTip({ exhausted: 2 }, new Set())).toBe('breakTip.exhausted.base');
    expect(chooseBreakTip({ outOfBoard: 1 }, new Set())).toBe('breakTip.outOfBoard.base');
  });

  it('途切れていなければ案内しない', () => {
    expect(chooseBreakTip({}, new Set())).toBeNull();
  });
});
