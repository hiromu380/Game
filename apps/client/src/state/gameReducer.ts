/**
 * 画面全体の状態と操作（React の useReducer で使う純粋関数）
 *
 * ゲームのルール自体は @chain-factory/sim のラン進行関数に任せ、
 * ここでは「何を選択中か」「演出を再生中か」など UI の状態だけを扱う。
 *
 * 組み立て中の操作は操作ログ（RunOp）としても記録する。デイリーの本番ではこれをサーバーへ送り、
 * サーバーが同じ関数で再生して検証する（盤面や予算そのものは送らない）。
 */
import type { OnlineErrorCode } from '../online/api';
import {
  simulate,
  abandonRun,
  BALANCE,
  applyOp,
  applyRunToMeta,
  commitShift,
  createInitialAchievements,
  getPart,
  planRestoreLayout,
  runTrial,
  startOvertime,
  rotateCcw,
  rotateCw,
  type AchievementProgress,
  type Board,
  type Dir4,
  type FloorLayer,
  type MetaProgress,
  type PartId,
  type RunActionResult,
  type RunError,
  type RunOp,
  type RunState,
  type ShiftOutcome,
  type ShiftReplay,
  type SimResult,
  type Unlock,
  scoreToString,
} from '@chain-factory/sim';
import { achievementsAfterCommit, achievementsAfterRanking } from './achievements';
import type { TrialRecord } from './commitCheck';
import { trialDelta, type TrialDelta } from '../playback/trialDelta';
import { findNewRecords, type NewRecord } from './records';
import { INPUT_CONFIG } from '../config/input';

/** 選択状態: 手持ちのパーツ（配置待ち） or 盤面のマス */
export type Selection =
  { kind: 'inventory'; partId: PartId; dir: Dir4 } | { kind: 'cell'; x: number; y: number } | null;

/** 再生中（または再生終了後に結果表示中）の演出 */
export type Playback =
  | {
      mode: 'trial';
      result: SimResult;
      finished: boolean;
      /** ひとつ前の試運転（並びを変える前）との差。比べられなければ null（playback/trialDelta.ts） */
      delta: TrialDelta | null;
    }
  | {
      mode: 'commit';
      result: SimResult;
      finished: boolean;
      /** 確定後のラン（再生が終わって閉じたら run に反映する） */
      nextRun: RunState;
      outcome: ShiftOutcome;
    }
  /** ラン終了画面から: このランでいちばん連鎖した本番をもう一度見る（ランは変わらない） */
  | { mode: 'replay'; result: SimResult; finished: boolean; replay: ShiftReplay };

/**
 * 遊び方
 * - normal:   通常のラン（端末に保存・メタ進行に反映）
 * - daily:    デイリー本番（本番シードはサーバーから。ランキング対象。端末には保存しない）
 * - practice: デイリーの練習（同じ条件で何度でも。ランキング・メタ進行には反映しない）
 */
export type PlayMode =
  | { kind: 'normal' }
  | { kind: 'daily'; dailyId: string; number: number }
  | { kind: 'practice'; dailyId: string; number: number };

/** 画面に出すエラー（i18n の `error.<キー>`）。ラン操作のエラーと通信のエラー */
export type GameError = RunError | `online.${OnlineErrorCode}`;

export interface GameState {
  run: RunState;
  mode: PlayMode;
  /** 前回の本番以降の操作ログ（デイリーの本番でサーバーへ送る） */
  pendingOps: RunOp[];
  /** デイリーの本番でサーバーの応答を待っている */
  awaitingServer: boolean;
  selection: Selection;
  playback: Playback | null;
  /** 直近の操作エラー（i18n キーの一部） */
  error: GameError | null;
  /** 直近に再生した結果（デバッグ表示用。再生を閉じても残す） */
  lastResult: SimResult | null;
  /** 直前の試運転の盤面と出荷量（本番の確認で「この並びで試したか」を見る。state/commitCheck.ts） */
  lastTrial: TrialRecord | null;
  /** メタ進行（ランをまたいで残る） */
  meta: MetaProgress;
  /** 直前に終わったランで新しく解放されたもの（結果画面で表示） */
  unlocks: Unlock[];
  /** このランで更新した自己ベスト（ラン終了画面に出す。セーブしない） */
  newRecords: NewRecord[];
  /** 実績（解除済み・デイリーの参加日数。ランをまたいで残る） */
  achievements: AchievementProgress;
  /** 解放したが、まだ一度も買っていないパーツ（ショップに「NEW」の印。セーブする） */
  newParts: PartId[];
  /**
   * 直前の操作の手応え（効果音用）。seq が変わるたびに1回鳴らす。
   * reducer は純粋関数のまま、音を鳴らすのは画面側（App）に任せるための仕組み
   */
  feedback: { kind: FeedbackKind; seq: number } | null;
  /**
   * 「元に戻す」用: 盤面の操作（配置・回転・手持ちに戻す）1回ごとの逆の操作（新しいものが最後）。
   * 戻すときも操作ログに積む（デイリーのサーバー検証で同じように再生できる）。
   * 購入・売却・リロール・今日の出来事の選択・シフトの切り替えをはさんだら空にする（そこより前には戻せない）
   */
  undo: UndoEntry[];
  /** 「やり直す」用: 元に戻した操作（新しいものが最後）。新しく盤面を操作したら空にする */
  redo: UndoEntry[];
}

/** 元に戻す・やり直すの1回分（画面の操作1回で増えた操作と、その逆） */
export interface UndoEntry {
  /** 元に戻すときに積む操作 */
  inverse: RunOp[];
  /** やり直すときに積む操作（もとの操作そのまま） */
  forward: RunOp[];
}

/** 操作の手応えの種類（サウンドマニフェストのキーと同じ名前） */
export type FeedbackKind = 'place' | 'rotate' | 'buy' | 'sell' | 'reroll' | 'returnPart' | 'error';

export type GameAction =
  /**
   * 新しいラン・デイリー・練習に入る / 通常のランに戻る。
   * ランの組み立て（相場・体験版の制限など）は画面側で行う（state/newRun.ts、online/dailyRun.ts）
   */
  | { type: 'loadRun'; run: RunState; mode: PlayMode }
  /** 全シフトクリア後に延長戦へ進む */
  | { type: 'startOvertime' }
  /** ランを諦める（通常ラン・練習だけ。デイリー本番はサーバーに記録が残るので諦められない） */
  | { type: 'giveUp' }
  | { type: 'buy'; offerIndex: number }
  | { type: 'selectInventory'; partId: PartId }
  | { type: 'clickCell'; x: number; y: number }
  /** マウスホイール（PC）: 置こうとしているパーツの向きを回す（ccw: 反時計回り） */
  | { type: 'rotatePlacing'; ccw: boolean }
  /** 右クリック（PC）: 置こうとしているパーツの向き、またはそのマスのパーツを回す */
  | { type: 'rightClickCell'; x: number; y: number }
  /** 長押し（スマホ）・ダブルクリック: そのマスのパーツを手持ちに戻す */
  | { type: 'longPressCell'; x: number; y: number }
  /** ドラッグ: 置いたパーツを空きマスへ動かす（向きはそのまま） */
  | { type: 'movePart'; from: { x: number; y: number }; to: { x: number; y: number } }
  | { type: 'rotate' }
  /** 選択を解除する（コントローラーの B・Esc） */
  | { type: 'deselect' }
  | { type: 'returnSelected' }
  /** 盤面のパーツをすべて手持ちに戻す */
  | { type: 'returnAll' }
  /** 昨日の配置を呼び出す（2日目以降の朝。手持ちのパーツを前の日の最後の盤面のとおりに置く） */
  | { type: 'restoreLayout' }
  | { type: 'sellSelected' }
  /** 盤面のパーツを売却する（ショップへドラッグしたとき） */
  | { type: 'sellCell'; x: number; y: number }
  | { type: 'reroll' }
  /** 今日のイベント（2日目以降の朝）を候補から選ぶ */
  | { type: 'chooseEvent'; index: number }
  | { type: 'startTrial' }
  | { type: 'startCommit' }
  /** デイリー: サーバーが検証して返した本番シードで確定する */
  | { type: 'serverCommitted'; seed: number }
  | { type: 'serverCommitFailed'; error: GameError }
  | { type: 'playbackFinished' }
  | { type: 'closePlayback' }
  /** デイリーのランキングで自分の順位を受け取った（上位○% の実績） */
  | { type: 'dailyRanked'; topPercent: number }
  /** 撮影モード: 盤面を差し替える（書き出した JSON の読み込み。ui/CapturePanel.tsx） */
  | { type: 'captureLoadBoard'; board: Board; floor?: FloorLayer }
  /** 撮影モード: 指定したシードで本番を実行する（見栄えの良い連鎖を何度でも再現する） */
  | { type: 'captureCommit'; seed: number }
  /** 直前の盤面の操作を元に戻す（Ctrl+Z） */
  | { type: 'undo' }
  /** 元に戻した操作をやり直す（Ctrl+Y・Ctrl+Shift+Z） */
  | { type: 'redo' }
  /** ラン終了画面: いちばんの本番をもう一度見る */
  | { type: 'replayBest' };

export function createGameState(
  run: RunState,
  meta: MetaProgress,
  mode: PlayMode = { kind: 'normal' },
  achievements: AchievementProgress = createInitialAchievements(),
  newParts: PartId[] = [],
): GameState {
  return {
    run,
    mode,
    pendingOps: [],
    awaitingServer: false,
    selection: null,
    playback: null,
    error: null,
    lastResult: null,
    lastTrial: null,
    meta,
    unlocks: [],
    newRecords: [],
    achievements,
    newParts,
    feedback: null,
    undo: [],
    redo: [],
  };
}

/** 新しく解放したパーツを「NEW」の印の一覧に足す */
function withUnlockedParts(newParts: PartId[], unlocks: Unlock[]): PartId[] {
  const added = unlocks.flatMap((u) =>
    u.kind === 'part' && !newParts.includes(u.partId) ? [u.partId] : [],
  );
  return added.length > 0 ? [...newParts, ...added] : newParts;
}

/** 手応えを記録する */
function withFeedback(state: GameState, kind: FeedbackKind): GameState {
  return { ...state, feedback: { kind, seq: (state.feedback?.seq ?? 0) + 1 } };
}

/** ラン進行関数の結果を GameState に反映する（成功なら kind の手応え、失敗なら error） */
function applyRunResult(
  state: GameState,
  result: RunActionResult,
  kind: FeedbackKind,
  selection = state.selection,
): GameState {
  if (!result.ok) return withFeedback({ ...state, error: result.error }, 'error');
  return withFeedback({ ...state, run: result.state, selection, error: null }, kind);
}

/** 操作を1つ適用し、成功したら操作ログに記録する */
function applyRunOp(
  state: GameState,
  op: RunOp,
  kind: FeedbackKind,
  selection = state.selection,
): GameState {
  const result = applyOp(state.run, op);
  const next = applyRunResult(state, result, kind, selection);
  if (!result.ok) return next;
  // 新しいパーツは、一度買ったら「NEW」の印を外す
  const bought = op.op === 'buy' ? state.run.shop[op.offerIndex]?.partId : undefined;
  const newParts =
    bought && state.newParts.includes(bought)
      ? state.newParts.filter((id) => id !== bought)
      : state.newParts;
  return { ...next, newParts, pendingOps: [...state.pendingOps, op] };
}

/** 本番の結果を再生に渡す（シードは通常・練習なら省略、デイリーはサーバーから） */
function beginCommit(state: GameState, seed?: number): GameState {
  const committed = commitShift(state.run, seed === undefined ? {} : { seed });
  if ('error' in committed) return { ...state, awaitingServer: false, error: committed.error };
  // 通常のランは、終わったらその場でメタ進行に反映する（再生中にリロードされても実績が残るように）。
  // デイリー・練習は全員同じ条件で遊ぶモードなので、メタ進行には反映しない
  const recorded =
    state.mode.kind === 'normal'
      ? applyRunToMeta(state.meta, committed.state)
      : { meta: state.meta, unlocks: [], run: committed.state };
  const achievements = achievementsAfterCommit(state.achievements, {
    mode: state.mode,
    before: state.run,
    committed,
    meta: recorded.meta === state.meta ? undefined : recorded.meta,
  });
  return {
    ...state,
    meta: recorded.meta,
    unlocks: recorded.unlocks,
    newParts: withUnlockedParts(state.newParts, recorded.unlocks),
    newRecords:
      recorded.meta === state.meta ? [] : findNewRecords(state.meta.records, committed.state),
    achievements,
    pendingOps: [],
    awaitingServer: false,
    selection: null,
    error: null,
    lastResult: committed.result,
    playback: {
      mode: 'commit',
      result: committed.result,
      finished: false,
      nextRun: recorded.run,
      outcome: committed.outcome,
    },
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  const next = reduceGame(state, action);
  if (next === state) return state;
  // 元に戻す・やり直すは、それぞれの処理で履歴を入れ替える（逆の逆を積まない）
  if (action.type === 'undo' || action.type === 'redo') return next;
  const undo = nextUndoStack(state, next);
  // 新しく操作した（またはシフトが変わった）ら、やり直しの履歴は捨てる
  const redo =
    next.redo.length > 0 && (next.pendingOps !== state.pendingOps || undo !== next.undo)
      ? []
      : next.redo;
  return undo === next.undo && redo === next.redo ? next : { ...next, undo, redo };
}

/** 操作の逆（盤面の操作だけ）。戻せない操作は null */
function inverseOf(run: RunState, op: RunOp): RunOp[] | null {
  switch (op.op) {
    case 'place':
      return [{ op: 'return', x: op.x, y: op.y }];
    case 'return': {
      const part = getPart(run.board, op.x, op.y);
      return part ? [{ op: 'place', partId: part.id, x: op.x, y: op.y, dir: part.dir }] : null;
    }
    case 'rotate':
      // 時計回りに3回 = 反時計回りに1回
      return [op, op, op];
    default:
      return null;
  }
}

/** 1回の画面の操作で増えた操作ログから、元に戻すための逆の操作をまとめて積む */
function nextUndoStack(before: GameState, next: GameState): UndoEntry[] {
  const sameShift =
    next.run.seed === before.run.seed &&
    next.run.shiftIndex === before.run.shiftIndex &&
    next.run.phase === 'building' &&
    next.mode === before.mode;
  if (!sameShift) return next.undo.length > 0 ? [] : next.undo;
  const added =
    next.pendingOps !== before.pendingOps &&
    next.pendingOps.length > before.pendingOps.length &&
    next.pendingOps[before.pendingOps.length - 1] === before.pendingOps.at(-1)
      ? next.pendingOps.slice(before.pendingOps.length)
      : [];
  if (added.length === 0) return next.undo;
  let run = before.run;
  const group: RunOp[] = [];
  for (const op of added) {
    const inverse = inverseOf(run, op);
    if (!inverse) return [];
    group.unshift(...inverse);
    const applied = applyOp(run, op);
    if (!applied.ok) return [];
    run = applied.state;
  }
  return [...next.undo, { inverse: group, forward: added }].slice(-INPUT_CONFIG.undoLimit);
}

/** 直前の盤面の操作を元に戻す（逆の操作を操作ログに積む。途中で失敗したら、そこで止めて履歴を空にする） */
function undoLast(state: GameState): GameState {
  if (state.playback || state.awaitingServer || state.run.phase !== 'building') return state;
  const entry = state.undo.at(-1);
  if (!entry) return state;
  const next = applyOps(state, entry.inverse);
  if (next.error) return { ...next, undo: [], redo: [] };
  return {
    ...next,
    undo: state.undo.slice(0, -1),
    redo: [...state.redo, entry].slice(-INPUT_CONFIG.undoLimit),
  };
}

/** 元に戻した操作をやり直す（もとの操作をもう一度操作ログに積む） */
function redoLast(state: GameState): GameState {
  if (state.playback || state.awaitingServer || state.run.phase !== 'building') return state;
  const entry = state.redo.at(-1);
  if (!entry) return state;
  const next = applyOps(state, entry.forward);
  if (next.error) return { ...next, undo: [], redo: [] };
  return {
    ...next,
    undo: [...state.undo, entry].slice(-INPUT_CONFIG.undoLimit),
    redo: state.redo.slice(0, -1),
  };
}

/** 操作をまとめて積む（途中で失敗したら、そこで止める。error が入る） */
function applyOps(state: GameState, ops: RunOp[]): GameState {
  let next: GameState = { ...state, selection: null };
  for (const op of ops) {
    next = applyRunOp(next, op, 'returnPart', null);
    if (next.error) return next;
  }
  return next;
}

function reduceGame(state: GameState, action: GameAction): GameState {
  // 演出の再生中・サーバーの応答待ちは、再生・応答に関する操作以外を受け付けない
  const busyAllowed = ['playbackFinished', 'closePlayback', 'loadRun', 'dailyRanked'];
  if (state.playback && !busyAllowed.includes(action.type)) return state;
  if (
    state.awaitingServer &&
    !['serverCommitted', 'serverCommitFailed', 'dailyRanked'].includes(action.type)
  ) {
    return state;
  }

  switch (action.type) {
    case 'undo':
      return undoLast(state);

    case 'redo':
      return redoLast(state);

    case 'loadRun':
      return createGameState(
        action.run,
        state.meta,
        action.mode,
        state.achievements,
        state.newParts,
      );

    case 'dailyRanked':
      return {
        ...state,
        achievements: achievementsAfterRanking(state.achievements, action.topPercent),
      };

    case 'startOvertime': {
      const next = startOvertime(state.run);
      if (!next) return state;
      return {
        ...createGameState(next, state.meta, state.mode, state.achievements, state.newParts),
        lastResult: state.lastResult,
      };
    }

    case 'buy': {
      // 購入したパーツをそのまま「配置待ち」にしておくと操作が速い
      const offer = state.run.shop[action.offerIndex];
      const selection: Selection = offer
        ? { kind: 'inventory', partId: offer.partId, dir: 1 }
        : null;
      return applyRunOp(state, { op: 'buy', offerIndex: action.offerIndex }, 'buy', selection);
    }

    case 'selectInventory':
      return {
        ...state,
        selection: { kind: 'inventory', partId: action.partId, dir: 1 },
        error: null,
      };

    case 'giveUp': {
      if (state.mode.kind === 'daily') return state;
      const given = abandonRun(state.run);
      if (!given) return state;
      // 通常ランは、確定したシフトの分だけメタ進行に記録する（本番の確定と同じ扱い）
      const recorded =
        state.mode.kind === 'normal'
          ? applyRunToMeta(state.meta, given)
          : { meta: state.meta, unlocks: [], run: given };
      return {
        ...state,
        run: recorded.run,
        meta: recorded.meta,
        unlocks: recorded.unlocks,
        newParts: withUnlockedParts(state.newParts, recorded.unlocks),
        newRecords: recorded.meta === state.meta ? [] : findNewRecords(state.meta.records, given),
        selection: null,
        error: null,
      };
    }

    case 'deselect':
      return state.selection ? { ...state, selection: null, error: null } : state;

    case 'clickCell': {
      const { x, y } = action;
      const part = getPart(state.run.board, x, y);

      // 手持ちのパーツを選択中で空きマスをクリック → 配置
      if (state.selection?.kind === 'inventory' && part === null) {
        const { partId, dir } = state.selection;
        const next = applyRunOp(state, { op: 'place', partId, x, y, dir }, 'place');
        if (next.error) return next;
        // まだ同じパーツが手持ちにあれば続けて置けるよう選択を維持する
        const remaining = next.run.inventory[partId] ?? 0;
        return { ...next, selection: remaining > 0 ? state.selection : null };
      }
      // 選択中のパーツをもう一度クリック（タップ）→ 回転（スマホでも回せるように）
      if (
        part !== null &&
        state.selection?.kind === 'cell' &&
        state.selection.x === x &&
        state.selection.y === y
      ) {
        return applyRunOp(state, { op: 'rotate', x, y }, 'rotate');
      }
      // パーツのあるマス → そのマスを選択
      if (part !== null) return { ...state, selection: { kind: 'cell', x, y }, error: null };
      // 空きマス → 選択解除
      return { ...state, selection: null, error: null };
    }

    case 'rotatePlacing': {
      const sel = state.selection;
      if (sel?.kind !== 'inventory') return state;
      const dir = action.ccw ? rotateCcw(sel.dir) : rotateCw(sel.dir);
      return withFeedback({ ...state, selection: { ...sel, dir } }, 'rotate');
    }

    case 'rightClickCell': {
      const { x, y } = action;
      // 手持ちのパーツを置こうとしているとき → 置く向きを回す（どのマスの上でも）
      if (state.selection?.kind === 'inventory') return gameReducer(state, { type: 'rotate' });
      // パーツのあるマス → 選んで回す
      if (getPart(state.run.board, x, y) !== null) {
        return applyRunOp(
          { ...state, selection: { kind: 'cell', x, y }, error: null },
          { op: 'rotate', x, y },
          'rotate',
        );
      }
      // 空きマス → 選択解除
      return { ...state, selection: null, error: null };
    }

    case 'rotate': {
      const sel = state.selection;
      if (sel?.kind === 'inventory')
        return withFeedback({ ...state, selection: { ...sel, dir: rotateCw(sel.dir) } }, 'rotate');
      if (sel?.kind === 'cell')
        return applyRunOp(state, { op: 'rotate', x: sel.x, y: sel.y }, 'rotate');
      return state;
    }

    case 'returnSelected': {
      // 手持ちに戻したパーツはそのまま「配置待ち」にして、移動を1クリックで済ませる
      const sel = state.selection;
      if (sel?.kind !== 'cell') return state;
      const part = getPart(state.run.board, sel.x, sel.y);
      const selection: Selection = part
        ? { kind: 'inventory', partId: part.id, dir: part.dir }
        : null;
      return applyRunOp(state, { op: 'return', x: sel.x, y: sel.y }, 'returnPart', selection);
    }

    case 'returnAll': {
      // 1マスずつ「手持ちに戻す」操作として記録する（デイリーのサーバー検証で同じように再生できるように）
      const { board } = state.run;
      let next: GameState = { ...state, selection: null };
      let returned = 0;
      for (let y = 0; y < board.height; y++) {
        for (let x = 0; x < board.width; x++) {
          if (!getPart(board, x, y)) continue;
          next = applyRunOp(next, { op: 'return', x, y }, 'returnPart', null);
          if (next.error) return next;
          returned++;
        }
      }
      return returned > 0 ? next : state;
    }

    case 'restoreLayout': {
      // ふつうの「置く」操作の列として記録する（デイリーのサーバー検証で同じように再生できる。元に戻すも1回でまとめて戻る）
      const ops = planRestoreLayout(state.run);
      if (ops.length === 0) return state;
      let next: GameState = { ...state, selection: null };
      for (const op of ops) {
        next = applyRunOp(next, op, 'place', null);
        if (next.error) return next;
      }
      return next;
    }

    case 'movePart': {
      // 「手持ちに戻す → 置く」の2つの操作として記録する（デイリーのサーバー検証で同じように再生できるように）
      const { from, to } = action;
      const part = getPart(state.run.board, from.x, from.y);
      if (!part || (from.x === to.x && from.y === to.y)) return state;
      if (getPart(state.run.board, to.x, to.y)) {
        return withFeedback({ ...state, error: 'cellOccupied' }, 'error');
      }
      const returned = applyRunOp(state, { op: 'return', x: from.x, y: from.y }, 'place');
      if (returned.error) return returned;
      const placed = applyRunOp(
        returned,
        { op: 'place', partId: part.id, x: to.x, y: to.y, dir: part.dir },
        'place',
      );
      // 置けなかった（工事中のマスなど）ときは、動かす前に戻す
      if (placed.error) return withFeedback({ ...state, error: placed.error }, 'error');
      return { ...placed, selection: { kind: 'cell', x: to.x, y: to.y } };
    }

    case 'longPressCell': {
      // 長押ししたマスを選んだことにして「手持ちに戻す」と同じ処理をする
      if (!getPart(state.run.board, action.x, action.y)) return state;
      const selected: GameState = {
        ...state,
        selection: { kind: 'cell', x: action.x, y: action.y },
      };
      return gameReducer(selected, { type: 'returnSelected' });
    }

    case 'sellSelected': {
      const sel = state.selection;
      if (sel?.kind !== 'cell') return state;
      return applyRunOp(state, { op: 'sell', x: sel.x, y: sel.y }, 'sell', null);
    }

    case 'sellCell': {
      if (!getPart(state.run.board, action.x, action.y)) return state;
      return applyRunOp(state, { op: 'sell', x: action.x, y: action.y }, 'sell', null);
    }

    case 'chooseEvent':
      return applyRunOp(state, { op: 'chooseEvent', index: action.index }, 'buy', null);

    case 'reroll':
      return applyRunOp(state, { op: 'reroll' }, 'reroll');

    case 'startTrial': {
      // 試運転ごとにシードが変わる（試運転回数が増えた run を保持する）
      const trial = runTrial(state.run);
      return {
        ...state,
        run: trial.state,
        playback: {
          mode: 'trial',
          result: trial.result,
          finished: false,
          delta: trialDelta(state.lastTrial, state.run, trial.result.score),
        },
        lastResult: trial.result,
        lastTrial: nextTrialRecord(state.lastTrial, state.run, scoreToString(trial.result.score)),
        error: null,
      };
    }

    case 'startCommit':
      // デイリー本番は本番シードをサーバーに求める（送信は画面側。応答で serverCommitted が来る）
      if (state.run.config.commitSeedMode === 'external') {
        return state.run.phase === 'building'
          ? { ...state, awaitingServer: true, error: null }
          : state;
      }
      return beginCommit(state);

    case 'serverCommitted':
      return state.awaitingServer ? beginCommit(state, action.seed) : state;

    case 'serverCommitFailed':
      return withFeedback({ ...state, awaitingServer: false, error: action.error }, 'error');

    case 'playbackFinished':
      return state.playback ? { ...state, playback: { ...state.playback, finished: true } } : state;

    case 'captureLoadBoard':
      return state.run.phase === 'building'
        ? {
            ...state,
            run: withCaptureFloor({ ...state.run, board: action.board }, action.floor),
            selection: null,
            error: null,
          }
        : state;

    case 'captureCommit':
      return state.run.phase === 'building' ? beginCommit(state, action.seed) : state;

    case 'replayBest': {
      const replay = state.run.bestReplay;
      if (state.run.phase === 'building' || !replay) return state;
      const { board, floor, seed, rules } = replay;
      const result = simulate({ board, floor, seed, rules });
      return { ...state, playback: { mode: 'replay', result, finished: false, replay } };
    }

    case 'closePlayback': {
      const pb = state.playback;
      if (!pb) return state;
      if (pb.mode === 'commit') return { ...state, run: pb.nextRun, playback: null };
      return { ...state, playback: null };
    }
  }
}

/**
 * 保存すべきラン。本番の再生中はすでに結果が確定しているので、
 * リロードでやり直せないよう確定後のランを保存する。
 * デイリー・練習は端末に保存しない（デイリーはサーバーから再開する）ので null
 */
export function getPersistedRun(state: GameState): RunState | null {
  if (state.mode.kind !== 'normal') return null;
  return state.playback?.mode === 'commit' ? state.playback.nextRun : state.run;
}

/**
 * 撮影モード: その日の床を、読み込んだ床に差し替える（ボーナス床・出来事の床は消す）。
 * 撮影専用で、通常のプレイでは使わない（床はランシードから決まる）
 */
function withCaptureFloor(run: RunState, floor: FloorLayer | undefined): RunState {
  if (!floor) return run;
  const perDay = run.config.shiftsPerDay;
  const day = Math.floor(run.shiftIndex / perDay);
  const stages = run.config.stages ?? { days: [], balance: BALANCE.stages };
  const days = [...stages.days];
  days[day] = floor;
  return {
    ...run,
    config: { ...run.config, stages: { ...stages, days } },
    bonusFloor: null,
    dayEvent: run.dayEvent ? { ...run.dayEvent, floorChanges: [] } : run.dayEvent,
  };
}

/** 試運転の記録を足す。同じ並び・シフトの続きなら出荷量を積み、並びが変わったら最初から */
function nextTrialRecord(previous: TrialRecord | null, run: RunState, score: string): TrialRecord {
  const same = previous && previous.board === run.board && previous.shiftIndex === run.shiftIndex;
  const earlier = same ? (previous.scores ?? [previous.score]) : [];
  return {
    board: run.board,
    shiftIndex: run.shiftIndex,
    score,
    scores: [...earlier, score].slice(-TRIAL_HISTORY_LIMIT),
  };
}

/** 見込みに使う試運転の数（古いものから捨てる） */
const TRIAL_HISTORY_LIMIT = 20;
