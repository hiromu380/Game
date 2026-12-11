import { createDailyRun, createInitialMeta, createRun, replayOps } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import {
  createGameState,
  gameReducer,
  getPersistedRun,
  type GameAction,
  type GameState,
} from '../src/state/gameReducer';

const apply = (state: GameState, ...actions: GameAction[]) => actions.reduce(gameReducer, state);

describe('画面の状態遷移', () => {
  it('手持ちを選んで空きマスをクリックすると配置、パーツのマスをクリックすると選択', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 0, y: 0 },
    );
    expect(state.run.board.cells[0]).toEqual({ id: 'switch', dir: 1 });
    expect(state.selection).toBeNull();

    state = apply(state, { type: 'clickCell', x: 0, y: 0 }, { type: 'rotate' });
    expect(state.selection).toEqual({ kind: 'cell', x: 0, y: 0 });
    expect(state.run.board.cells[0]).toEqual({ id: 'switch', dir: 2 });

    // 選択中のパーツをもう一度タップ → 回転（スマホ操作）
    state = apply(state, { type: 'clickCell', x: 0, y: 0 });
    expect(state.run.board.cells[0]).toEqual({ id: 'switch', dir: 3 });
  });

  it('右クリック: 置く前なら向きを、置いたパーツならそのパーツを回す。空きマスなら選択解除', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'switch' },
      { type: 'rightClickCell', x: 3, y: 3 },
    );
    expect(state.selection).toEqual({ kind: 'inventory', partId: 'switch', dir: 2 });
    state = apply(state, { type: 'clickCell', x: 0, y: 0 }, { type: 'rightClickCell', x: 0, y: 0 });
    expect(state.run.board.cells[0]).toEqual({ id: 'switch', dir: 3 });
    expect(state.selection).toEqual({ kind: 'cell', x: 0, y: 0 });
    state = apply(state, { type: 'rightClickCell', x: 4, y: 4 });
    expect(state.selection).toBeNull();
  });

  it('ホイール: 置く前の向きだけを回す（置いたパーツは回さない）', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'switch' },
      { type: 'rotatePlacing', ccw: true },
    );
    expect(state.selection).toEqual({ kind: 'inventory', partId: 'switch', dir: 0 });
    state = apply(
      state,
      { type: 'rotatePlacing', ccw: false },
      { type: 'rotatePlacing', ccw: false },
    );
    expect(state.selection).toEqual({ kind: 'inventory', partId: 'switch', dir: 2 });
    state = apply(state, { type: 'clickCell', x: 0, y: 0 }, { type: 'clickCell', x: 0, y: 0 });
    const before = state;
    expect(apply(state, { type: 'rotatePlacing', ccw: false })).toBe(before);
  });

  it('再生中は配置などの操作を受け付けない', () => {
    let state = apply(createGameState(createRun(1), createInitialMeta()), { type: 'startTrial' });
    const before = state;
    state = apply(state, { type: 'selectInventory', partId: 'dock' });
    expect(state).toBe(before);
  });

  it('本番の再生中は確定後のランを保存対象にし、閉じると反映される', () => {
    let state = apply(createGameState(createRun(1), createInitialMeta()), { type: 'startCommit' });
    expect(state.playback?.mode).toBe('commit');
    expect(getPersistedRun(state)?.phase).toBe('failed'); // 何も置いていないのでノルマ未達
    expect(state.run.phase).toBe('building'); // 表示は再生が終わるまで元のまま
    state = apply(state, { type: 'playbackFinished' }, { type: 'closePlayback' });
    expect(state.run.phase).toBe('failed');
  });

  it('試運転するたびに試運転回数が増える（シードが変わる）', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'startTrial' },
      { type: 'playbackFinished' },
      { type: 'closePlayback' },
    );
    state = apply(state, { type: 'startTrial' });
    expect(state.run.trialCount).toBe(2);
  });

  it('手持ちに戻すとそのまま配置待ちになり、別のマスへ移動できる', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'returnSelected' },
    );
    expect(state.selection).toEqual({ kind: 'inventory', partId: 'dock', dir: 1 });
    state = apply(state, { type: 'clickCell', x: 4, y: 4 });
    expect(state.run.board.cells[4 * 7 + 4]).toEqual({ id: 'dock', dir: 1 });
    expect(state.run.board.cells[1 * 7 + 1]).toBeNull();
  });

  it('売却すると予算が増え、スイッチは売却できない', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 0, y: 0 },
      { type: 'clickCell', x: 0, y: 0 },
    );
    const budget = state.run.budget;
    state = apply(state, { type: 'sellSelected' });
    expect(state.run.budget).toBeGreaterThan(budget);

    state = apply(
      state,
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 0, y: 0 },
      { type: 'clickCell', x: 0, y: 0 },
      { type: 'sellSelected' },
    );
    expect(state.error).toBe('cannotSell');
  });

  it('リロールで品揃えが変わり、予算が減る', () => {
    const before = createGameState(createRun(1), createInitialMeta());
    const after = apply(before, { type: 'reroll' });
    expect(after.run.rerollCount).toBe(1);
    expect(after.run.budget).toBeLessThan(before.run.budget);
  });

  it('ランが終わるとメタ進行に記録され、次のランに反映される', () => {
    let state = apply(createGameState(createRun(1), createInitialMeta()), { type: 'startCommit' });
    expect(state.meta.records.runsPlayed).toBe(1);
    state = apply(
      state,
      { type: 'playbackFinished' },
      { type: 'closePlayback' },
      { type: 'loadRun', run: createRun(2), mode: { kind: 'normal' } },
    );
    expect(state.meta.records.runsPlayed).toBe(1);
    expect(state.run.phase).toBe('building');
  });

  it('操作の手応え（効果音用）を記録する: 成功は操作の種類、失敗は error', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 0, y: 0 },
    );
    expect(state.feedback).toEqual({ kind: 'place', seq: 1 });
    state = apply(state, { type: 'clickCell', x: 0, y: 0 }, { type: 'sellSelected' });
    expect(state.feedback?.kind).toBe('sell');
    state = apply(
      state,
      { type: 'selectInventory', partId: 'barrel' },
      { type: 'clickCell', x: 3, y: 3 },
    );
    expect(state.feedback?.kind).toBe('error');
    expect(state.feedback?.seq).toBe(3);
  });

  it('長押しでパーツを手持ちに戻し、そのまま配置待ちになる（スマホ操作）', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 2, y: 2 },
      { type: 'longPressCell', x: 2, y: 2 },
    );
    expect(state.run.board.cells[2 * 7 + 2]).toBeNull();
    expect(state.selection).toMatchObject({ kind: 'inventory', partId: 'dock' });
    expect(state.feedback?.kind).toBe('returnPart');
  });
});

describe('操作ログとデイリー本番', () => {
  const daily = () => {
    const run = createDailyRun('2026-10-01');
    return createGameState(run, createInitialMeta(), {
      kind: 'daily',
      dailyId: '2026-10-01',
      number: 1,
    });
  };

  it('成功した操作だけが操作ログに記録され、再生すると同じ状態になる', () => {
    let state = createGameState(createRun(1), createInitialMeta());
    state = apply(
      state,
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'rotate' }, // 盤面のパーツを回転
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 1, y: 1 }, // 埋まっているマスへの配置は失敗（記録しない）
      { type: 'buy', offerIndex: 99 }, // 存在しない商品（記録しない）
      { type: 'reroll' },
    );
    expect(state.pendingOps.map((op) => op.op)).toEqual(['place', 'rotate', 'reroll']);
    const replayed = replayOps(createRun(1), state.pendingOps);
    expect(replayed.ok && replayed.state).toEqual(state.run);
  });

  it('デイリーは本番でサーバーの応答を待ち、返ってきたシードで確定する', () => {
    let state = apply(
      daily(),
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 1, y: 3 },
      { type: 'startCommit' },
    );
    expect(state.awaitingServer).toBe(true);
    expect(state.playback).toBeNull();
    // 応答待ちの間は操作できない
    expect(apply(state, { type: 'reroll' })).toBe(state);

    state = apply(state, { type: 'serverCommitted', seed: 123 });
    expect(state.awaitingServer).toBe(false);
    expect(state.playback?.mode).toBe('commit');
    expect(state.pendingOps).toEqual([]);
    // デイリーは端末に保存しない・メタ進行に反映しない
    expect(getPersistedRun(state)).toBeNull();
    expect(state.meta).toEqual(createInitialMeta());
  });

  it('サーバーが拒否したら操作ログを残したまま組み立てに戻る', () => {
    let state = apply(daily(), { type: 'reroll' }, { type: 'startCommit' });
    state = apply(state, { type: 'serverCommitFailed', error: 'online.network' });
    expect(state).toMatchObject({ awaitingServer: false, error: 'online.network', playback: null });
    expect(state.pendingOps).toEqual([{ op: 'reroll' }]);
  });
});

describe('実績', () => {
  it('本番の結果で解除し、ランを替えても残る', () => {
    // 何も置かずに本番 → 出荷量 0（隠し実績）
    let state = apply(createGameState(createRun(1), createInitialMeta()), { type: 'startCommit' });
    expect(state.achievements.unlocked).toEqual(['ACH_ZERO']);
    state = apply(state, { type: 'loadRun', run: createRun(2), mode: { kind: 'normal' } });
    expect(state.achievements.unlocked).toEqual(['ACH_ZERO']);
  });

  it('デイリー本番の確定で参加日数を数え、ランキングの順位で上位の実績を判定する', () => {
    const run = createDailyRun('2026-10-01');
    let state = createGameState(run, createInitialMeta(), {
      kind: 'daily',
      dailyId: '2026-10-01',
      number: 1,
    });
    state = apply(state, { type: 'startCommit' }, { type: 'serverCommitted', seed: 1 });
    expect(state.achievements.dailyDays).toBe(1);
    expect(state.achievements.unlocked).toContain('ACH_DAILY_FIRST');
    state = apply(state, { type: 'dailyRanked', topPercent: 50 });
    expect(state.achievements.unlocked).not.toContain('ACH_DAILY_TOP10');
    state = apply(state, { type: 'dailyRanked', topPercent: 3 });
    expect(state.achievements.unlocked).toContain('ACH_DAILY_TOP10');
  });

  it('練習はデイリーの参加日数に数えない', () => {
    const run = createDailyRun('2026-10-01');
    let state = createGameState(
      { ...run, config: { ...run.config, commitSeedMode: 'derived' } },
      createInitialMeta(),
      { kind: 'practice', dailyId: '2026-10-01', number: 1 },
    );
    state = apply(state, { type: 'startCommit' });
    expect(state.achievements.dailyDays).toBe(0);
  });
});

describe('ドラッグでの移動', () => {
  const placed = () =>
    apply(
      createGameState(createRun(1), createInitialMeta()),
      { type: 'selectInventory', partId: 'gear' },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'rotate' }, // 置いたギアを選んで回す（向きを変えておく）
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 3, y: 1 },
    );

  it('空きマスへ動かすと向きはそのまま。操作ログは「戻す → 置く」で、再生すると同じ盤面になる', () => {
    const before = placed();
    const gear = before.run.board.cells[1 * before.run.board.width + 1]!;
    const state = apply(before, { type: 'movePart', from: { x: 1, y: 1 }, to: { x: 2, y: 4 } });
    const width = state.run.board.width;
    expect(state.run.board.cells[1 * width + 1]).toBeNull();
    expect(state.run.board.cells[4 * width + 2]).toEqual(gear);
    expect(state.selection).toEqual({ kind: 'cell', x: 2, y: 4 });
    expect(state.pendingOps.slice(-2).map((op) => op.op)).toEqual(['return', 'place']);
    const replayed = replayOps(createRun(1), state.pendingOps);
    expect(replayed.ok && replayed.state.board).toEqual(state.run.board);
  });

  it('ふさがっているマスへは動かせない（盤面も操作ログも変わらない）', () => {
    const before = placed();
    const state = apply(before, { type: 'movePart', from: { x: 1, y: 1 }, to: { x: 3, y: 1 } });
    expect(state.run).toBe(before.run);
    expect(state.pendingOps).toBe(before.pendingOps);
    expect(state.error).toBe('cellOccupied');
  });
});

describe('ドラッグで売却', () => {
  it('ショップへ落とすと売却され、予算が増えて操作ログに sell が残る', () => {
    const before = apply(
      createGameState(createRun(1), createInitialMeta()),
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 2, y: 2 },
    );
    const state = apply(before, { type: 'sellCell', x: 2, y: 2 });
    expect(state.run.board.cells[2 * 7 + 2]).toBeNull();
    expect(state.run.budget).toBeGreaterThan(before.run.budget);
    expect(state.pendingOps.at(-1)).toEqual({ op: 'sell', x: 2, y: 2 });
    expect(state.feedback?.kind).toBe('sell');
  });

  it('スイッチは売れない', () => {
    const state = apply(
      createGameState(createRun(1), createInitialMeta()),
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 0, y: 0 },
      { type: 'sellCell', x: 0, y: 0 },
    );
    expect(state.error).toBe('cannotSell');
    expect(state.run.board.cells[0]).not.toBeNull();
  });
});

describe('全部戻す', () => {
  it('盤面のパーツをすべて手持ちに戻し、1マスずつ「戻す」として記録する', () => {
    const before = apply(
      createGameState(createRun(1), createInitialMeta()),
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 3, y: 1 },
    );
    const state = apply(before, { type: 'returnAll' });
    expect(state.run.board.cells.every((cell) => cell === null)).toBe(true);
    expect(state.run.inventory).toEqual(createRun(1).inventory);
    expect(state.selection).toBeNull();
    expect(state.pendingOps.slice(-2)).toEqual([
      { op: 'return', x: 1, y: 1 },
      { op: 'return', x: 3, y: 1 },
    ]);
    const replayed = replayOps(createRun(1), state.pendingOps);
    expect(replayed.ok && replayed.state).toEqual(state.run);
  });

  it('盤面が空なら何もしない', () => {
    const state = createGameState(createRun(1), createInitialMeta());
    expect(apply(state, { type: 'returnAll' })).toBe(state);
  });
});

describe('昨日の配置を呼び出す', () => {
  it('前の日の盤面のとおりに手持ちのパーツを置き、ふつうの配置の操作として記録する（元に戻すで1回で戻る）', () => {
    const placed = apply(
      createGameState(createRun(1), createInitialMeta()),
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 3, y: 1 },
    );
    // 2日目の朝に片付けた状態を作る（前の日の盤面だけを残し、パーツは手持ちへ）
    const run = { ...createRun(1), previousDayBoard: placed.run.board };
    const before = createGameState(run, createInitialMeta());
    const state = apply(before, { type: 'restoreLayout' });
    expect(state.run.board).toEqual(placed.run.board);
    expect(state.pendingOps.every((op) => op.op === 'place')).toBe(true);
    const replayed = replayOps(run, state.pendingOps);
    expect(replayed.ok && replayed.state).toEqual(state.run);
    expect(apply(state, { type: 'undo' }).run.board).toEqual(run.board);
    // もう呼び出すものがなければ何もしない
    expect(apply(state, { type: 'restoreLayout' })).toBe(state);
  });
});

describe('新しく解放したパーツの印（NEW）', () => {
  it('ランの記録で解放したパーツに印を付け、一度買ったら外す', () => {
    const meta = createInitialMeta();
    const played = { ...meta, records: { ...meta.records, runsPlayed: 1 } };
    // 何も置かずに本番 → ノルマ未達でランが終わり、2回目のランとして記録される（仕分け機が解放される）
    let state = apply(createGameState(createRun(1), played), { type: 'startCommit' });
    expect(state.newParts).toContain('sorter');

    const run = createRun(1);
    const partId = run.shop[0]!.partId;
    state = createGameState(run, meta, undefined, undefined, [partId, 'sorter']);
    state = apply(state, { type: 'buy', offerIndex: 0 });
    expect(state.error).toBeNull();
    expect(state.newParts).toEqual(partId === 'sorter' ? [] : ['sorter']);
  });
});

describe('諦める', () => {
  it('通常ランは脱落で終わり、確定したシフトの分をメタ進行に記録する', () => {
    let state = apply(createGameState(createRun(1), createInitialMeta()), { type: 'startCommit' });
    state = apply(state, { type: 'playbackFinished' }, { type: 'closePlayback' });
    // 何も置かずに本番 → ノルマ未達で終わるので、別のランで試す
    state = apply(state, { type: 'loadRun', run: createRun(2), mode: { kind: 'normal' } });
    const before = state.meta.records.runsPlayed;
    state = apply(state, { type: 'giveUp' });
    expect(state.run.phase).toBe('failed');
    // 1シフトも確定していないランは記録しない
    expect(state.meta.records.runsPlayed).toBe(before);
  });

  it('デイリー本番は諦められない', () => {
    const state = createGameState(createDailyRun('2026-10-01'), createInitialMeta(), {
      kind: 'daily',
      dailyId: '2026-10-01',
      number: 1,
    });
    expect(apply(state, { type: 'giveUp' })).toBe(state);
  });
});

describe('元に戻す（Ctrl+Z）', () => {
  const start = () =>
    apply(
      createGameState(createRun(1), createInitialMeta()),
      { type: 'selectInventory', partId: 'gear' },
      { type: 'clickCell', x: 1, y: 1 },
      { type: 'clickCell', x: 1, y: 1 }, // 選ぶ
      { type: 'clickCell', x: 1, y: 1 }, // もう一度で回転
    );

  it('回転 → 配置の順に1回ずつ戻り、戻した操作も操作ログに残る（再生すると同じ盤面）', () => {
    let state = start();
    const width = state.run.board.width;
    expect(state.run.board.cells[width + 1]).toEqual({ id: 'gear', dir: 2 });
    expect(state.undo).toHaveLength(2);

    state = apply(state, { type: 'undo' });
    expect(state.run.board.cells[width + 1]).toEqual({ id: 'gear', dir: 1 });
    state = apply(state, { type: 'undo' });
    expect(state.run.board.cells[width + 1]).toBeNull();
    expect(state.run.inventory.gear).toBe(createRun(1).inventory.gear);
    expect(state.undo).toEqual([]);
    expect(apply(state, { type: 'undo' })).toBe(state);

    const replayed = replayOps(createRun(1), state.pendingOps);
    expect(replayed.ok && replayed.state).toEqual(state.run);
  });

  it('移動・全部戻すは1回の操作としてまとめて戻る', () => {
    let state = apply(start(), { type: 'movePart', from: { x: 1, y: 1 }, to: { x: 4, y: 4 } });
    const width = state.run.board.width;
    state = apply(state, { type: 'undo' });
    expect(state.run.board.cells[width + 1]).toEqual({ id: 'gear', dir: 2 });
    expect(state.run.board.cells[4 * width + 4]).toBeNull();

    const board = state.run.board;
    state = apply(state, { type: 'returnAll' }, { type: 'undo' });
    expect(state.run.board).toEqual(board);
  });

  it('元に戻した操作はやり直せる（Ctrl+Y）。新しく操作したら、やり直しの履歴は消える', () => {
    let state = start();
    const width = state.run.board.width;
    const placed = state.run.board;
    state = apply(state, { type: 'undo' }, { type: 'undo' });
    expect(state.run.board.cells[width + 1]).toBeNull();
    expect(state.redo).toHaveLength(2);

    state = apply(state, { type: 'redo' });
    expect(state.run.board.cells[width + 1]).toEqual({ id: 'gear', dir: 1 });
    state = apply(state, { type: 'redo' });
    expect(state.run.board).toEqual(placed);
    expect(state.redo).toEqual([]);
    expect(state.undo).toHaveLength(2);
    expect(apply(state, { type: 'redo' })).toBe(state);
    // やり直した操作も操作ログに残る（再生すると同じ盤面）
    const replayed = replayOps(createRun(1), state.pendingOps);
    expect(replayed.ok && replayed.state).toEqual(state.run);

    // 戻してから別の操作をすると、やり直しはできない
    state = apply(
      state,
      { type: 'undo' },
      { type: 'movePart', from: { x: 1, y: 1 }, to: { x: 3, y: 3 } },
    );
    expect(state.redo).toEqual([]);
  });

  it('移動もまとめてやり直せる', () => {
    let state = apply(start(), { type: 'movePart', from: { x: 1, y: 1 }, to: { x: 4, y: 4 } });
    const moved = state.run.board;
    state = apply(state, { type: 'undo' }, { type: 'redo' });
    expect(state.run.board).toEqual(moved);
  });

  it('購入・リロールをはさんだら、それより前には戻せない', () => {
    const state = apply(start(), { type: 'buy', offerIndex: 0 });
    expect(state.undo).toEqual([]);
    expect(apply(state, { type: 'undo' })).toBe(state);
  });
});

describe('ラン終了画面: いちばんの連鎖をもう一度見る', () => {
  const finished = () => {
    // スイッチ → 出荷口を置いて本番（1シフト目で終わらせるため、そのあと諦める）
    let state = apply(
      createGameState(createRun(1), createInitialMeta()),
      { type: 'selectInventory', partId: 'switch' },
      { type: 'clickCell', x: 0, y: 0 },
      { type: 'selectInventory', partId: 'dock' },
      { type: 'clickCell', x: 1, y: 0 },
      { type: 'startCommit' },
      { type: 'playbackFinished' },
      { type: 'closePlayback' },
    );
    if (state.run.phase === 'building') state = apply(state, { type: 'giveUp' });
    return state;
  };

  it('残した本番を同じ結果で再生し、閉じてもランは変わらない', () => {
    const state = finished();
    expect(state.run.phase).not.toBe('building');
    const best = state.run.bestReplay!;
    expect(best.shiftIndex).toBe(0);

    const replaying = apply(state, { type: 'replayBest' });
    expect(replaying.playback?.mode).toBe('replay');
    expect(replaying.playback?.result.stats.chainCount).toBe(best.chainCount);
    expect(getPersistedRun(replaying)).toBe(state.run);

    const closed = apply(replaying, { type: 'playbackFinished' }, { type: 'closePlayback' });
    expect(closed.playback).toBeNull();
    expect(closed.run).toBe(state.run);
  });

  it('組み立て中・記録がないときは何もしない', () => {
    const building = createGameState(createRun(1), createInitialMeta());
    expect(apply(building, { type: 'replayBest' })).toBe(building);
    const gaveUp = apply(building, { type: 'giveUp' });
    expect(apply(gaveUp, { type: 'replayBest' })).toBe(gaveUp);
  });
});
