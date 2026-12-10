import { DEFAULT_RULES, type Board, type FloorLayer } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import { bestPlacementCells, reachedEmptyCells } from '../src/board/hints';

const emptyFloor = (board: Board): FloorLayer => board.cells.map(() => null);

/** 3×3 の盤面（上段と左右にパーツ、真ん中と下段は空き） */
const board: Board = {
  width: 3,
  height: 3,
  cells: [
    { id: 'conveyor', dir: 1 },
    { id: 'conveyor', dir: 1 },
    { id: 'conveyor', dir: 1 },
    { id: 'conveyor', dir: 2 },
    null,
    { id: 'conveyor', dir: 2 },
    null,
    null,
    null,
  ],
};

describe('配置の手がかり', () => {
  it('プレス機は、隣のパーツがいちばん多い空きマスを示す', () => {
    const hints = bestPlacementCells(board, emptyFloor(board), DEFAULT_RULES, 'press');
    // 真ん中(4)は上・左・右の3つと隣り合う
    expect(hints?.cells).toEqual([4]);
    expect(hints?.badge.kind).toBe('mul');
  });

  it('使用不可のマスは候補にしない', () => {
    const floor = emptyFloor(board);
    floor[4] = { tile: 'blocked', source: 'stage' };
    const hints = bestPlacementCells(board, floor, DEFAULT_RULES, 'press');
    expect(hints?.cells).not.toContain(4);
  });

  it('置き場所で効果が変わらないパーツ・どこでも同じときは出さない', () => {
    expect(bestPlacementCells(board, emptyFloor(board), DEFAULT_RULES, 'conveyor')).toBeNull();
    expect(bestPlacementCells(board, emptyFloor(board), DEFAULT_RULES, 'gear')).toBeNull();
    const blank: Board = { width: 3, height: 3, cells: Array.from({ length: 9 }, () => null) };
    // 何もない盤面のコイルは、どこに置いても同じ
    expect(bestPlacementCells(blank, emptyFloor(blank), DEFAULT_RULES, 'coil')).toBeNull();
  });
});

describe('信号が届く空きマス', () => {
  it('スイッチから出た信号が入って消える空きマスを返す', () => {
    // スイッチ(0) → コンベア(1, 下向き) → 空き(4)。右の(2)へは行かない
    const b: Board = {
      width: 3,
      height: 3,
      cells: [
        { id: 'switch', dir: 1 },
        { id: 'conveyor', dir: 2 },
        null,
        null,
        null,
        null,
        null,
        null,
        null,
      ],
    };
    expect(reachedEmptyCells(b, emptyFloor(b), DEFAULT_RULES)).toEqual([4]);
  });

  it('使用不可のマスに入った信号は数えない（置けないので）', () => {
    const b: Board = {
      width: 2,
      height: 1,
      cells: [{ id: 'switch', dir: 1 }, null],
    };
    const floor: FloorLayer = [null, { tile: 'blocked', source: 'stage' }];
    expect(reachedEmptyCells(b, floor, DEFAULT_RULES)).toEqual([]);
  });

  it('スイッチがなければ何も返さない', () => {
    expect(reachedEmptyCells(board, emptyFloor(board), DEFAULT_RULES)).toEqual([]);
  });
});
