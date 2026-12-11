/**
 * ゲーム画面。ゲーム状態を持ち、盤面（PixiJS）と各 UI パネルをつなぐ
 *
 * このファイル以下（PixiJS を含む）は遅延読み込みされる（boot/loadGame.ts）。
 * 画面幅が狭いとき（スマホ縦画面）は、盤面の下にショップ・手持ちをタブで切り替えて出す。
 */
import {
  createRunWithConfig,
  dailyRunSeed,
  getCurrentEconomy,
  getCurrentFloor,
  type FloorParams,
  getCurrentRules,
  getCurrentShift,
  getDayAndPeriod,
  getPart,
  getRefund,
  getRerollCost,
  isDayStart,
  isEventPending,
  planRestoreLayout,
  scoreToString,
  SIM_VERSION,
  type RunState,
  type Score,
  type PartId,
} from '@chain-factory/sim';
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { LOGO_ASSETS } from './assets/manifest';
import type { BoardLabels, BoardViewState } from './board/BoardRenderer';
import { PixiBoard, type BoardApi } from './board/PixiBoard';
import { audio } from './audio/AudioEngine';
import { INPUT_CONFIG } from './config/input';
import { LAYOUT } from './config/layout';
import { useI18n } from './i18n';
import { api, OnlineError } from './online/api';
import { getMarket, priceTrends } from './online/market';
import { useSettings } from './settings/SettingsContext';
import { SettingsPanel } from './settings/SettingsPanel';
import type { PlaybackSpeed } from './playback/timeline';
import { createGameState, gameReducer, getPersistedRun, type PlayMode } from './state/gameReducer';
import { setLiveScore } from './state/liveScore';
import { createInitialState, isTutorialRun, startNewNormalRun } from './state/newRun';
import { useWindowFocus } from './state/useWindowFocus';
import { useMediaQuery } from './state/useMediaQuery';
import { useGameControls } from './input/useGameControls';
import { useInputMode } from './input/useInputMode';
import { useSteamAchievements } from './platform/useSteamAchievements';
import { loadRun, saveGame } from './state/saveStore';
import { BossNotice, findBossToShow } from './ui/BossNotice';
import { CommitConfirm } from './ui/CommitConfirm';
import { commitWarnings, trialForecast } from './state/commitCheck';
import { SellZone } from './ui/SellZone';
import { ShiftBanner } from './ui/ShiftBanner';
import { ShipFlights } from './ui/ShipFlights';
import { DayEventDialog, DayEventNotice } from './ui/DayEventDialog';
import { RocketGoal } from './ui/RocketProgress';
import { TutorialGuide } from './ui/TutorialGuide';
import {
  advanceTutorial,
  gearAvailability,
  startTutorial,
  tutorialCell,
  tutorialPart,
  updateTutorial,
  type TutorialState,
} from './state/tutorial';
import { ControlsPanel } from './ui/ControlsPanel';
import { DebugPanel } from './ui/DebugPanel';
import { Hud } from './ui/Hud';
import { InventoryPanel, inventoryItems } from './ui/InventoryPanel';
import { INVENTORY_SLOT_KEYS } from './config/controls';
import { KeyCapText } from './ui/KeyCap';
import { usePartDrag } from './ui/usePartDrag';
import { isKeyboardFocus } from './input/controls';
import { PlaybackPanel } from './ui/PlaybackPanel';
import { LaunchSequence } from './ui/LaunchSequence';
import { PartTipLayer } from './ui/PartTip';
import { AchievementToast, useAchievementToasts } from './ui/AchievementToasts';
import { installUiSounds } from './audio/uiSounds';
import { ReplayInfo } from './ui/ReplayInfo';
import { RunEndScreen } from './ui/RunEndScreen';
import { SelectionPanel } from './ui/SelectionPanel';
import { CapturePanel, type CaptureUi } from './ui/CapturePanel';
import { RunShare } from './ui/share/RunShare';
import { getRocketProgress } from './state/rocket';
import { DragGhost, isInventoryDropZone, isSellDropZone } from './ui/DragGhost';
import { GiveUpButton } from './ui/GiveUpButton';
import { DailyMenu } from './ui/online/DailyMenu';
import { FactoryBoard } from './ui/FactoryBoard';
import { ShopPanel } from './ui/ShopPanel';
import { UiIcon } from './ui/UiIcon';
import { WorkshopBackdrop } from './ui/WorkshopBackdrop';

/** ゲーム画面の始め方（デイリー・練習はメニューで組み立てたランを渡す） */
export interface GameStart {
  run: RunState;
  mode: PlayMode;
}

interface Props {
  /** null なら通常ラン（保存済みの続き or 新規） */
  start: GameStart | null;
  /** タイトル画面へ戻る */
  onTitle: () => void;
}

/** 床の効果量（文言に埋め込む） */
const floorAmounts = (params: FloorParams) => ({
  double: params.doubleMultiplier,
  add: params.addAmount,
  triple: params.tripleMultiplier,
});

/** 撮影モード（VITE_CAPTURE=1 のビルドだけ。ui/CapturePanel.tsx） */
const CAPTURE = import.meta.env.VITE_CAPTURE === '1';

/** デバッグ表示のボタンは開発中か ?debug を付けたときだけ出す */
const DEBUG_AVAILABLE =
  import.meta.env.DEV || new URLSearchParams(window.location.search).has('debug');

/** 画面の上にダイアログ（一覧・確認など）が開いているか（Esc・数字キーはダイアログの操作に任せる） */
function isDialogOpen(): boolean {
  return document.querySelector('.modal') !== null;
}

export function App({ start, onTitle }: Props) {
  const { t, formatScore, formatCompact } = useI18n();
  const [state, dispatch] = useReducer(gameReducer, start, (initialStart) => {
    const initial = createInitialState();
    return initialStart
      ? createGameState(
          initialStart.run,
          initial.meta,
          initialStart.mode,
          initial.achievements,
          initial.newParts,
        )
      : createGameState(
          initial.run,
          initial.meta,
          undefined,
          initial.achievements,
          initial.newParts,
        );
  });
  const compact = useMediaQuery(`(max-width: ${LAYOUT.compactMaxWidthPx}px)`);
  const fit = useMediaQuery(LAYOUT.fitQuery);
  const short = useMediaQuery(LAYOUT.shortQuery);
  /** ショップ・手持ちをタブで切り替えるか（狭い画面・高さの低い画面） */
  const tabbed = compact || short;
  /** 狭い画面で表示中のタブ */
  const [tab, setTab] = useState<'shop' | 'inventory'>('shop');
  /** デバッグ表示の開閉 */
  const [debugOpen, setDebugOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** 撮影モードの UI の表示 */
  const [captureUi, setCaptureUi] = useState<CaptureUi>('full');
  const [capturePeakFirst, setCapturePeakFirst] = useState(false);
  /** 撮影モード: 共有カードの確認 */
  const [sharePreview, setSharePreview] = useState(false);
  // ロケットの打ち上げ場面を出しているか（本編を全部クリアして結果を閉じたとき・撮影モードの確認）
  const [launching, setLaunching] = useState(false);
  /** デイリーのメニュー（開いていなければ null） */
  const [dailyMenu, setDailyMenu] = useState<'menu' | 'ranking' | null>(null);

  const { settings, updateSettings } = useSettings();
  // 再生速度は設定に覚える（1x・2x・スキップ）。撮影モードのスロー（0.25x・0.5x）はこの画面の間だけ
  const [slowSpeed, setSlowSpeed] = useState<PlaybackSpeed | null>(null);
  const speed: PlaybackSpeed = slowSpeed ?? settings.playbackSpeed;
  const setSpeed = useCallback(
    (next: PlaybackSpeed) => {
      if (next === 1 || next === 2 || next === 'skip') {
        setSlowSpeed(null);
        updateSettings({ playbackSpeed: next });
      } else {
        setSlowSpeed(next);
      }
    },
    [updateSettings],
  );
  const { run, selection, playback, error, mode } = state;
  const previousShift = useRef(run.shiftIndex);
  const playing = playback !== null || state.awaitingServer;
  // ラン終了画面から、いちばんの本番をもう一度見ているとき（盤面・床・ルール・時間帯はその本番のもの）
  const replay = playback?.mode === 'replay' ? playback.replay : null;
  // 連鎖の再生は、設定（Esc）を開いている間と、ほかのウィンドウに切り替えている間は止める
  // （撮影モードは録画ソフトを触っても止めない）
  const windowFocused = useWindowFocus();
  const playbackPaused =
    playback !== null && !playback.finished && (settingsOpen || (!windowFocused && !CAPTURE));

  // 初回ガイド（ガイド用のランの1シフト目。進み方は state/tutorial.ts）。ランを始め直したら最初から
  const [tutorial, setTutorial] = useState<TutorialState>(() => startTutorial(run));
  const tutorialOn =
    mode.kind === 'normal' &&
    !settings.tutorialDone &&
    isTutorialRun(run) &&
    tutorial.step !== 'done' &&
    (run.phase === 'building' || playing);
  const lastTrialScore = state.lastResult ? scoreToString(state.lastResult.score) : null;
  // ゲームの状態に合わせてガイドを進める（描画中に前回の値と比べて更新する。進まなければ同じオブジェクトが返る）
  if (tutorialOn) {
    const next = updateTutorial(tutorial, {
      run,
      lastTrialScore: state.lastResult?.score ?? null,
      playing,
    });
    if (next !== tutorial) setTutorial(next);
  }
  /** ガイドを終える（最後まで進めた・閉じた）。次のランからは出さない */
  const endTutorial = () => {
    setTutorial((current) => ({ ...current, step: 'done' }));
    updateSettings({ tutorialDone: true });
  };
  const guideStep = tutorialOn ? tutorial.step : null;
  // タブ表示では、ガイドの手順が変わったら、その手順で使う一覧（ショップ・手持ち）を開く
  const [tabGuideStep, setTabGuideStep] = useState(guideStep);
  if (guideStep !== tabGuideStep) {
    setTabGuideStep(guideStep);
    if (guideStep === 'buyGear') setTab('shop');
    else if (guideStep && tutorialPart(guideStep)) setTab('inventory');
  }

  // 状態が変わるたびに保存する。ランは通常モードのみ（デイリーはサーバーから再開する）。
  // デイリー・練習中は保存済みの通常ランを残したまま、メタ進行と実績だけを更新する
  const persistedRun = getPersistedRun(state);
  useEffect(() => {
    saveGame({
      run: persistedRun ?? undefined,
      meta: state.meta,
      achievements: state.achievements,
      newParts: state.newParts,
    });
  }, [persistedRun, state.meta, state.achievements, state.newParts]);

  // 実績と統計を Steam へ送る（起動時・解除や記録が変わったとき）。
  // 解除済みを毎回まとめて送るのは、オフラインで解除した分を後から送り直すため（Steam 側では二重に解除されない）
  useSteamAchievements(state.meta, state.achievements);
  // Web 版の実績解除の知らせ（再生中・打ち上げ中は待たせ、結果パネルが出たら出す）
  const achievementToast = useAchievementToasts(
    state.achievements.unlocked,
    (playback !== null && !playback.finished) || state.awaitingServer || launching,
  );
  const onRanked = useCallback(
    (topPercent: number) => dispatch({ type: 'dailyRanked', topPercent }),
    [],
  );

  // デイリー本番: 操作ログをサーバーへ送り、検証済みの本番シードを受け取る。
  // 同じシフトを二重に送らないよう、送信中のシフトを覚えておく（開発時の StrictMode の二重実行対策も兼ねる）
  const inflightShift = useRef<number | null>(null);
  useEffect(() => {
    if (!state.awaitingServer || mode.kind !== 'daily') return;
    if (inflightShift.current === run.shiftIndex) return;
    inflightShift.current = run.shiftIndex;
    api
      .commit(mode.dailyId, {
        simVersion: SIM_VERSION,
        shiftIndex: run.shiftIndex,
        ops: state.pendingOps,
      })
      .then((res) => dispatch({ type: 'serverCommitted', seed: res.seed }))
      .catch((e: unknown) =>
        dispatch({
          type: 'serverCommitFailed',
          error: `online.${e instanceof OnlineError ? e.code : 'network'}`,
        }),
      )
      .finally(() => {
        inflightShift.current = null;
      });
  }, [state.awaitingServer, state.pendingOps, mode, run.shiftIndex]);

  // 操作の手応え（配置・購入・エラーなど）の効果音。
  // feedback は操作のたびに新しいオブジェクトになるので、変わったときに1回鳴らす
  const { feedback } = state;
  useEffect(() => {
    if (feedback) audio.play(feedback.kind);
  }, [feedback]);

  // 本番の結果が出たときの効果音（ノルマ達成・全シフトクリア・ラン失敗）。
  // playback は再生終了時に finished: true の新しいオブジェクトになる
  useEffect(() => {
    if (playback?.mode !== 'commit' || !playback.finished) return;
    const next = playback.nextRun.phase;
    audio.play(next === 'failed' ? 'runFailed' : next === 'cleared' ? 'runCleared' : 'quotaMet');
  }, [playback]);

  // BGM: 組み立て中（夜のボスシフトは別の曲）とラン終了で切り替える。連鎖の再生中は小さくして、効果音の音階を聞かせる
  const bgm =
    run.phase !== 'building' ? 'result' : findBossToShow(run)?.isNow ? 'boss' : 'building';
  useEffect(() => {
    audio.playBgm(bgm);
    return () => audio.playBgm(null);
  }, [bgm]);
  const chainPlaying = (playback !== null && !playback.finished) || state.awaitingServer;
  useEffect(() => {
    audio.duckBgm(chainPlaying);
  }, [chainPlaying]);

  // 操作卓の奥で鳴る工場音。朝・昼・夜と、夜のトラブル発生中で音色を変える。
  const { period: ambiencePeriod } = getDayAndPeriod(run, replay?.shiftIndex);
  const bossActive = findBossToShow(run)?.isNow ?? false;
  useEffect(() => {
    audio.playAmbience(ambiencePeriod, bossActive);
    return () => audio.playAmbience(null, false);
  }, [ambiencePeriod, bossActive]);

  // シフトが進んだときだけ構内チャイムを鳴らす。初回表示では鳴らさない。
  useEffect(() => {
    if (previousShift.current === run.shiftIndex) return;
    previousShift.current = run.shiftIndex;
    audio.play(bossActive ? 'bossAlert' : 'shiftStart');
  }, [run.shiftIndex, bossActive]);

  // 新しい解放があれば結果画面で鳴らす
  const showingUnlocks = !playing && run.phase !== 'building' && state.unlocks.length > 0;
  useEffect(() => {
    if (showingUnlocks) audio.play('unlock');
  }, [showingUnlocks]);

  // Ctrl+Z（Mac は ⌘Z）: 盤面の操作を元に戻す。Ctrl+Y・Ctrl+Shift+Z: やり直す。
  // 文字入力中はブラウザの取り消しに任せる
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      const type = key === 'z' ? (e.shiftKey ? 'redo' : 'undo') : key === 'y' ? 'redo' : null;
      if (!type) return;
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      e.preventDefault();
      dispatch({ type });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Delete: 選んでいる盤面のパーツを売る（キーボードで売る手段。マウスは売却エリアへドラッグかボタン）。
  // 組み立て中でパーツを選んでいるときだけ（選んでいなければ reducer が何もしない）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      if (isDialogOpen()) return;
      e.preventDefault();
      dispatch({ type: 'sellSelected' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // メニューのボタンの音（ホバー・クリック）
  useEffect(() => installUiSounds(), []);

  // 画面を離れるときに、出荷量の途中経過を消す（次に開いたときに前の値が残らないように）
  useEffect(() => () => setLiveScore(null), []);

  // 手持ち・ショップのパーツをマウスで盤面へドラッグ: 手持ちは置く、ショップは買って置く。
  // 盤面の外で離したら、手持ちは選んだまま（クリックで選んだのと同じ）、ショップは何もしない
  const boardApi = useRef<BoardApi | null>(null);
  const partDrag = usePartDrag({
    onStart: (source) => {
      if (source.kind === 'inventory') dispatch({ type: 'selectInventory', partId: source.partId });
    },
    onDrop: (source, client) => {
      const cell = boardApi.current?.cellAtClient(client.x, client.y);
      if (!cell) return;
      if (source.kind === 'shop') dispatch({ type: 'buy', offerIndex: source.offerIndex });
      dispatch({ type: 'clickCell', x: cell.x, y: cell.y });
    },
  });

  // 盤面に渡す表示状態（選択中のマス・配置しようとしているパーツ）
  const boardView = useMemo<BoardViewState>(
    () =>
      replay
        ? {
            board: replay.board,
            rules: replay.rules,
            floor: replay.floor,
            upcomingBlocked: [],
            highlight: null,
            placing: null,
            shiftKey: `replay:${run.seed}:${replay.shiftIndex}`,
            guideCell: null,
          }
        : {
            board: run.board,
            rules: getCurrentRules(run),
            floor: getCurrentFloor(run),
            // 夜シフトの補修工事で使えなくなるマスを、朝・昼のうちから予告表示する
            upcomingBlocked: (() => {
              const boss = findBossToShow(run);
              return boss && !boss.isNow ? boss.entry.blockedCells : [];
            })(),
            highlight: selection?.kind === 'cell' ? { x: selection.x, y: selection.y } : null,
            // ショップから盤面へドラッグしている間は、買って置いたときの姿（向きは買ったときの既定）を見本に出す
            placing:
              partDrag.dragging?.kind === 'shop'
                ? { partId: partDrag.dragging.partId, dir: 1 }
                : selection?.kind === 'inventory'
                  ? { partId: selection.partId, dir: selection.dir }
                  : null,
            shiftKey: `${run.seed}:${run.shiftIndex}`,
            guideCell: guideStep ? tutorialCell(guideStep) : null,
          },
    [run, selection, guideStep, replay, partDrag.dragging],
  );

  // 盤面に出す文言（言語が変わったら作り直す）
  const boardLabels = useMemo<BoardLabels>(
    () => ({
      getPartName: (partId) => t(`part.${partId}.name`),
      formatIncome: (amount) => t('playback.incomePop', { amount }),
      getBreakLabel: (reason) => t(`break.short.${reason}`),
      formatChain: (count) => t('playback.chainCounter', { count }),
      getCutInTitle: () => t('playback.cutIn'),
      getQuotaCrossLabel: () => t('playback.quotaCross'),
      getQuotaMilestoneLabel: (times) =>
        t('playback.quotaMilestone', { times: formatScore(scoreToString(times)) }),
      getStartCallout: (mode) =>
        t(mode === 'trial' ? 'playback.startTrial' : 'playback.startCommit'),
      getFloorShort: (tile, params) => t(`floor.${tile}.short`, floorAmounts(params)),
      getFloorDescription: (cell, params) =>
        t('floor.tooltip', {
          name: t(`floor.${cell.tile}.name`, floorAmounts(params)),
          desc: t(`floor.${cell.tile}.desc`, floorAmounts(params)),
          period:
            cell.source === 'bonus' || cell.source === 'event'
              ? t(`floor.period.${cell.source}`)
              : '',
        }),
      getReachedHint: () => t('board.reachedHint'),
      formatScore,
      formatCompact,
    }),
    [t, formatScore, formatCompact],
  );
  const effectSettings = useMemo(
    () => ({
      strength: settings.effects,
      shake: settings.shake,
      reduceFlashes: settings.reduceFlashes,
    }),
    [settings.effects, settings.shake, settings.reduceFlashes],
  );

  const onShip = useCallback((total: Score) => setLiveScore(scoreToString(total)), []);
  const onPlaybackFinish = useCallback(() => dispatch({ type: 'playbackFinished' }), []);
  const onCellClick = useCallback(
    (x: number, y: number) => dispatch({ type: 'clickCell', x, y }),
    [],
  );

  const onCellRightClick = useCallback(
    (x: number, y: number) => dispatch({ type: 'rightClickCell', x, y }),
    [],
  );

  // マウスホイール: 手持ちのパーツを置こうとしているときだけ向きを回す（それ以外はページのスクロールに使う）
  const wheelAt = useRef(0);
  const placing = state.selection?.kind === 'inventory';
  const onWheel = useCallback(
    (deltaY: number) => {
      if (!placing) return false;
      const now = performance.now();
      if (now - wheelAt.current >= INPUT_CONFIG.wheelRotateIntervalMs) {
        wheelAt.current = now;
        dispatch({ type: 'rotatePlacing', ccw: deltaY < 0 });
      }
      return true;
    },
    [placing],
  );

  const onCellLongPress = useCallback(
    (x: number, y: number) => dispatch({ type: 'longPressCell', x, y }),
    [],
  );

  // 置いたパーツのドラッグ: 盤面の空きマスへ落とすと移動、手持ちの一覧（またはタブ）へ落とすと手持ちに戻す、
  // 売却エリアへ落とすと売却
  const [dragging, setDragging] = useState<PartId | null>(null);
  const onCellDragStart = useCallback((_from: { x: number; y: number }, partId: PartId) => {
    setDragging(partId);
    // タブ表示では、落とし先の手持ちを見せる
    setTab('inventory');
  }, []);
  const onCellDragEnd = useCallback(
    (
      from: { x: number; y: number },
      target: { x: number; y: number } | null,
      client: { x: number; y: number },
    ) => {
      setDragging(null);
      if (target) {
        dispatch({ type: 'movePart', from, to: target });
        return;
      }
      const el = document.elementFromPoint(client.x, client.y);
      if (isInventoryDropZone(el)) {
        dispatch({ type: 'longPressCell', x: from.x, y: from.y });
      } else if (isSellDropZone(el)) {
        dispatch({ type: 'sellCell', x: from.x, y: from.y });
      }
    },
    [],
  );

  const startPlayback = (type: 'startTrial' | 'startCommit') => {
    setCommitConfirm(false);
    setLiveScore('0');
    dispatch({ type });
  };
  /** 本番の確認ダイアログ（押し間違い防止） */
  const [commitConfirm, setCommitConfirm] = useState(false);
  /**
   * 本番を押した: 確認を出す。設定で「危ないときだけ確認」にしていて、危ない理由がなければ確認せずに始める
   */
  const requestCommit = () => {
    if (settings.confirmOnlyWhenRisky && commitWarnings(run, state.lastTrial).length === 0) {
      startPlayback('startCommit');
    } else {
      setCommitConfirm(true);
    }
  };
  /** 試運転の結果を閉じて、そのまま次の試運転を始める（T を続けて押す・結果パネルのボタン） */
  const retryTrial = () => {
    dispatch({ type: 'closePlayback' });
    startPlayback('startTrial');
  };
  /** 試運転の結果を閉じて、そのまま本番へ（確認は通常どおり出す） */
  const commitFromTrial = () => {
    dispatch({ type: 'closePlayback' });
    requestCommit();
  };
  const closePlayback = () => {
    setLiveScore(null);
    // 本編の最後のシフトをクリアした本番の結果を閉じたら、ラン終了画面の前にロケットを打ち上げる
    if (
      playback?.mode === 'commit' &&
      playback.nextRun.phase === 'cleared' &&
      getRocketProgress(playback.nextRun).launched &&
      settings.effects !== 'minimal'
    ) {
      setLaunching(true);
    }
    dispatch({ type: 'closePlayback' });
  };

  // キーボード・コントローラーの操作（盤面のカーソル・一覧・試運転・本番）。ダイアログ中・ラン終了画面はメニューの操作
  const inputMode = useInputMode();
  const gameCursor = useGameControls({
    active:
      !settingsOpen &&
      !isEventPending(run) &&
      !commitConfirm &&
      dailyMenu === null &&
      (playing || run.phase === 'building'),
    width: run.board.width,
    height: run.board.height,
    playing,
    playbackFinished: playback?.finished ?? false,
    onPlace: onCellClick,
    onDeselect: () => dispatch({ type: 'deselect' }),
    onRotate: () => dispatch({ type: 'rotate' }),
    onUndo: () => dispatch({ type: 'undo' }),
    onReroll: () => dispatch({ type: 'reroll' }),
    onPickUp: onCellLongPress,
    onTrial: () => startPlayback('startTrial'),
    onCommit: () => requestCommit(),
    onClosePlayback: closePlayback,
    onRetryTrial: playback?.mode === 'trial' ? retryTrial : null,
    onCommitFromTrial: playback?.mode === 'trial' ? commitFromTrial : null,
    onSkipPlayback: () => boardApi.current?.skipPlayback(),
    onPausePlayback: () => setSettingsOpen(true),
    onShowPanel: setTab,
  });
  // 画面の上のキー操作（数字キー・Esc）を受け付けるか: ダイアログ・再生・打ち上げの演出中は受け付けない。
  // 一覧などコンポーネントの中で開くダイアログ（.modal）は、押した瞬間に DOM を見て判定する
  const screenKeysActive =
    !settingsOpen &&
    !isEventPending(run) &&
    !commitConfirm &&
    dailyMenu === null &&
    !playing &&
    !launching;
  // 数字キー 1〜9: 手持ちの n 番目のパーツを選ぶ（組み立て中だけ）
  const slotKeysActive = screenKeysActive && run.phase === 'building';
  const inventory = run.inventory;
  useEffect(() => {
    if (!slotKeysActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isDialogOpen()) return;
      const target = e.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      const index = INVENTORY_SLOT_KEYS.indexOf(e.key);
      const partId = inventoryItems(inventory)[index];
      if (index < 0 || !partId) return;
      e.preventDefault();
      dispatch({ type: 'selectInventory', partId });
    };
    // 捕捉の段階で受ける: メニューの操作（input/controls.ts）がダイアログを閉じる前の状態で判定するため
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [slotKeysActive, inventory]);
  // Esc: 何も選んでいないときは設定（一時停止のメニュー）を開く。選んでいるときは選択の解除（useGameControls）
  // 連鎖の再生中は、選択に関係なく設定を開いて再生を止める（一時停止）
  const hasSelection = state.selection !== null;
  const playbackRunning = playback !== null && !playback.finished;
  const pauseKeyActive =
    playbackRunning &&
    !settingsOpen &&
    !commitConfirm &&
    dailyMenu === null &&
    !launching &&
    !isEventPending(run);
  const escOpensSettings = (screenKeysActive && !hasSelection) || pauseKeyActive;
  useEffect(() => {
    if (!escOpensSettings) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat || isDialogOpen()) return;
      // キー操作でボタンにフォーカスしているときは、フォーカスを外すだけにする（useGameControls）
      if (!playbackRunning && isKeyboardFocus(document.activeElement)) return;
      // ここで使い切る（開いた設定を、同じ Esc でメニューの操作が閉じないように）
      e.preventDefault();
      e.stopPropagation();
      setSettingsOpen(true);
    };
    // 捕捉の段階で受ける: メニューの操作（input/controls.ts）がダイアログを閉じる前の状態で判定するため
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [escOpensSettings, playbackRunning]);
  const cursor = useMemo(
    () => (inputMode === 'pointer' ? null : { x: gameCursor.x, y: gameCursor.y }),
    [inputMode, gameCursor.x, gameCursor.y],
  );
  const newRun = () => {
    setLiveScore(null);
    // 練習は同じ条件で最初から。通常は新しいシードで
    if (mode.kind === 'practice') {
      dispatch({
        type: 'loadRun',
        run: createRunWithConfig(dailyRunSeed(mode.dailyId), run.config),
        mode,
      });
      return;
    }
    const next = startNewNormalRun(state.meta);
    setTutorial(startTutorial(next));
    dispatch({ type: 'loadRun', run: next, mode });
  };
  const enterRun = (next: RunState, nextMode: PlayMode) => {
    setLiveScore(null);
    setTutorial(startTutorial(next));
    setDailyMenu(null);
    dispatch({ type: 'loadRun', run: next, mode: nextMode });
  };
  /** 通常モードに戻る（保存済みのランがあれば続きから） */
  const backToNormal = () =>
    enterRun(loadRun() ?? startNewNormalRun(state.meta), { kind: 'normal' });

  // ショップの前日比（今日の相場で始めたランだけ）
  const trends = useMemo(() => priceTrends(getMarket(), run.config.economy.prices), [run.config]);

  const header = (
    <header className="app-header">
      <h1 className="app-header__title">
        <button
          className="app-header__home"
          disabled={playing}
          onClick={onTitle}
          aria-label={t('title.backToTitle')}
        >
          <img className="app-header__icon" src="./icon.svg" alt="" width={36} height={36} />
          <span className="app-header__name">{t('app.title')}</span>
          {/* PC 版はタイトルの文字の代わりにロゴを出す（CSS で切り替える） */}
          <img className="app-header__logo" src={LOGO_ASSETS.darkBackground} alt="" height={30} />
        </button>
      </h1>
      <div className="button-row app-header__actions">
        {mode.kind !== 'normal' && (
          <>
            <span className="mode-badge">
              {t(mode.kind === 'daily' ? 'mode.daily' : 'mode.practice', { number: mode.number })}
            </span>
            <button className="button--ghost" disabled={playing} onClick={backToNormal}>
              {t('mode.backToNormal')}
            </button>
          </>
        )}
        {mode.kind !== 'daily' && run.phase === 'building' && (
          <GiveUpButton disabled={playing} onGiveUp={() => dispatch({ type: 'giveUp' })} />
        )}
        <button className="button--ghost" disabled={playing} onClick={() => setDailyMenu('menu')}>
          <UiIcon name="daily" />
          {t('online.dailyButton')}
        </button>
        {DEBUG_AVAILABLE && (
          <button className="button--ghost" onClick={() => setDebugOpen((v) => !v)}>
            <UiIcon name="debug" />
            {t('debug.toggle')}
          </button>
        )}
        <button className="button--ghost" onClick={() => setSettingsOpen(true)}>
          <UiIcon name="settings" />
          {t('settings.open')}
          <KeyCapText label="Esc" />
        </button>
      </div>
      {settingsOpen && (
        <SettingsPanel onClose={() => setSettingsOpen(false)} pausedPlayback={playbackRunning} />
      )}
      {dailyMenu && (
        <DailyMenu
          initialView={dailyMenu}
          onEnter={enterRun}
          onClose={() => setDailyMenu(null)}
          onRanked={onRanked}
        />
      )}
    </header>
  );

  /** ドラッグ中のパーツを売却エリアへ落としたときの返金額（売れないパーツなら null） */
  const sellRefund =
    dragging && run.config.economy.prices[dragging] > 0 ? getRefund(run, dragging) : null;
  const shopPanel = (
    <ShopPanel
      rules={boardView.rules}
      economy={getCurrentEconomy(run)}
      offers={run.shop}
      budget={run.budget}
      rerollCost={getRerollCost(run)}
      trends={trends}
      disabled={playing}
      guidePartId={guideStep === 'buyGear' ? 'gear' : null}
      guideReroll={guideStep === 'buyGear' && gearAvailability(run) === 'reroll'}
      onBuy={(offerIndex) => dispatch({ type: 'buy', offerIndex })}
      dragBind={partDrag.bind}
      onReroll={() => dispatch({ type: 'reroll' })}
      stockKey={`${run.seed}:${run.shiftIndex}:${run.rerollCount}`}
      newParts={state.newParts}
    />
  );
  // 昨日の配置を呼び出せるパーツの数（2日目以降の朝だけ。今日の出来事を選ぶ前は出さない）
  const restorable = useMemo(
    () =>
      isDayStart(run, run.shiftIndex) && !isEventPending(run) ? planRestoreLayout(run).length : 0,
    [run],
  );
  const inventoryPanel = (
    <InventoryPanel
      rules={boardView.rules}
      inventory={run.inventory}
      selection={selection}
      disabled={playing}
      boardHasParts={run.board.cells.some((cell) => cell !== null)}
      guidePartId={guideStep && guideStep !== 'buyGear' ? tutorialPart(guideStep) : null}
      onSelect={(partId) => dispatch({ type: 'selectInventory', partId })}
      onReturnAll={() => dispatch({ type: 'returnAll' })}
      restorableCount={restorable}
      onRestoreLayout={() => dispatch({ type: 'restoreLayout' })}
      canUndo={state.undo.length > 0}
      onUndo={() => dispatch({ type: 'undo' })}
      dragBind={partDrag.bind}
    />
  );
  // 盤面のパーツを選んでいるか（PC 版は右下の掲示板の代わりに、選んだパーツの操作を出す）
  const selectedOnBoard =
    selection?.kind === 'cell' && getPart(run.board, selection.x, selection.y) !== null;
  const selectionPanel = (
    <SelectionPanel
      run={run}
      selection={selection}
      hideWhenEmpty={tabbed || fit}
      disabled={playing}
      onRotate={() => dispatch({ type: 'rotate' })}
      onReturn={() => dispatch({ type: 'returnSelected' })}
      onSell={() => dispatch({ type: 'sellSelected' })}
    />
  );

  // シフトの情報・目的の案内（初回ガイド）・夜シフトの予告。
  // 横長の画面では盤面をできるだけ大きくするため、盤面の上ではなく右の列の先頭に置く
  const runInfo = (
    <>
      <Hud
        run={run}
        budgetAlert={
          state.error === 'notEnoughBudget' && state.feedback?.kind === 'error'
            ? state.feedback.seq
            : 0
        }
      />
      {tutorialOn ? (
        <TutorialGuide
          tutorial={tutorial}
          run={run}
          lastTrialScore={lastTrialScore}
          onNext={() => {
            if (tutorial.step === 'finish') endTutorial();
            else setTutorial(advanceTutorial(tutorial, run));
          }}
          onSkip={endTutorial}
        />
      ) : (
        <RocketGoal run={run} />
      )}
      {/* 狭い画面でガイドを出している間は、今日の出来事・夜の予告を出さない（盤面を画面に収めるため。ガイドを終えれば出る） */}
      {!(compact && tutorialOn) && (
        <>
          <DayEventNotice run={run} />
          <BossNotice run={run} />
        </>
      )}
    </>
  );

  // ラン終了（全シフト達成 or ノルマ未達）
  if (!playing && run.phase !== 'building') {
    return (
      <div className="app app--result">
        {header}
        <WorkshopBackdrop
          run={run}
          meta={state.meta}
          playing={false}
          alert={false}
          outcome={getRocketProgress(run).launched ? 'met' : 'missed'}
        />
        <AchievementToast id={achievementToast} />
        {launching && <LaunchSequence run={run} onDone={() => setLaunching(false)} />}
        <RunEndScreen
          run={run}
          meta={state.meta}
          unlocks={state.unlocks}
          newRecords={state.newRecords}
          covered={launching}
          achievements={state.achievements}
          mode={mode}
          onViewRanking={() => setDailyMenu('ranking')}
          onBackToNormal={backToNormal}
          onRetry={newRun}
          onReplay={() => {
            setLiveScore(null);
            dispatch({ type: 'replayBest' });
          }}
          onOvertime={() => {
            setLiveScore(null);
            dispatch({ type: 'startOvertime' });
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`app ${compact ? 'app--compact' : ''} ${fit ? 'app--fit' : ''} ${short ? 'app--short' : ''} capture-ui--${captureUi} ${dragging ? 'is-dragging-part' : ''} app--period-${ambiencePeriod} ${bossActive ? 'is-boss-shift' : ''}`}
      style={{ '--board-max': `${LAYOUT.boardMaxPx}px` } as CSSProperties}
    >
      {dragging && <DragGhost partId={dragging} />}
      {partDrag.dragging && <DragGhost partId={partDrag.dragging.partId} hideOverBoard />}
      <ShipFlights />
      {!playing && <PartTipLayer rules={getCurrentRules(run)} />}
      <AchievementToast id={achievementToast} />
      {/* .layout は盤面の大きさの基準（container-type）で固定配置の基準にもなるため、ダイアログはその外に置く */}
      {/* 2日目以降の朝: 今日の出来事を選ぶまでは組み立てられない */}
      {isEventPending(run) && !playing && run.phase === 'building' && (
        <DayEventDialog run={run} onChoose={(index) => dispatch({ type: 'chooseEvent', index })} />
      )}
      {commitConfirm && !playing && (
        <CommitConfirm
          warnings={commitWarnings(run, state.lastTrial)}
          onConfirm={() => startPlayback('startCommit')}
          onCancel={() => setCommitConfirm(false)}
        />
      )}
      {CAPTURE && (
        <CapturePanel
          board={run.board}
          ui={captureUi}
          speed={speed}
          onUiChange={setCaptureUi}
          onSpeedChange={setSpeed}
          floor={getCurrentFloor(run)}
          onLoadBoard={(board, floor) => dispatch({ type: 'captureLoadBoard', board, floor })}
          peakFirst={capturePeakFirst}
          onPeakFirstChange={setCapturePeakFirst}
          onCommit={(seed) => {
            setLiveScore(null);
            dispatch({ type: 'captureCommit', seed });
          }}
          onPreviewShare={() => setSharePreview(true)}
          onPreviewLaunch={() => setLaunching(true)}
        />
      )}
      {CAPTURE && launching && <LaunchSequence run={run} onDone={() => setLaunching(false)} />}
      {CAPTURE && sharePreview && (
        <div
          className="modal"
          role="dialog"
          aria-modal="true"
          onClick={() => setSharePreview(false)}
        >
          <div className="modal__body panel share-preview" onClick={(e) => e.stopPropagation()}>
            <RunShare run={run} />
            <button className="button--ghost" onClick={() => setSharePreview(false)} data-close>
              {t('catalog.close')}
            </button>
          </div>
        </div>
      )}
      {header}
      <WorkshopBackdrop
        run={run}
        meta={state.meta}
        periodOf={replay?.shiftIndex}
        playing={playing}
        alert={bossActive}
        outcome={
          playback?.mode === 'commit' && playback.finished
            ? playback.nextRun.phase === 'failed'
              ? 'missed'
              : 'met'
            : null
        }
      />
      {!fit && runInfo}
      <main className="layout">
        <div className="layout__board">
          <PixiBoard
            view={boardView}
            labels={boardLabels}
            effectSettings={effectSettings}
            playbackResult={playback?.result ?? null}
            playbackMode={playback?.mode === 'trial' ? 'trial' : 'commit'}
            quota={replay ? replay.quota : getCurrentShift(run).quota}
            peakFirst={CAPTURE && capturePeakFirst}
            speed={speed}
            paused={playbackPaused}
            cursor={cursor}
            onCellClick={onCellClick}
            onCellLongPress={onCellLongPress}
            onCellRightClick={onCellRightClick}
            onWheel={onWheel}
            onCellDragStart={onCellDragStart}
            onCellDragEnd={onCellDragEnd}
            onShip={onShip}
            onPlaybackFinish={onPlaybackFinish}
            apiRef={boardApi}
          />
          {/* 再生中は隠すだけ（外すと、試運転のあとに出直してしまう） */}
          <ShiftBanner run={run} hidden={playing} />
          {playback && (
            <PlaybackPanel
              playback={playback}
              run={run}
              paused={playbackPaused}
              records={mode.kind === 'normal' ? state.meta.records : undefined}
              onClose={closePlayback}
              onRetryTrial={retryTrial}
              onCommitFromTrial={commitFromTrial}
            />
          )}
          {error && <div className="toast">{t(`error.${error}`)}</div>}
          {state.awaitingServer && <div className="toast">{t('daily.committing')}</div>}
        </div>
        <aside className="layout__side">
          {replay ? (
            <ReplayInfo
              replay={replay}
              shiftsPerDay={run.config.shiftsPerDay}
              onClose={closePlayback}
              playing={!playback?.finished}
              speed={speed}
              onSpeedChange={setSpeed}
            />
          ) : (
            <>
              {fit && <div className="layout__info">{runInfo}</div>}
              <ControlsPanel
                playing={playing}
                compact={compact}
                inputMode={inputMode}
                speed={speed}
                onTrial={() => startPlayback('startTrial')}
                onCommit={() => requestCommit()}
                onSpeedChange={setSpeed}
                forecast={tutorialOn ? null : trialForecast(run, state.lastTrial)}
                guide={
                  guideStep === 'trial' || guideStep === 'trialAgain'
                    ? 'trial'
                    : guideStep === 'commit'
                      ? 'commit'
                      : null
                }
              />
              {/* タブ表示では選択中のパーツの操作をタブの上に出す（何も選んでいなければ出さない） */}
              {tabbed && selectionPanel}
              {tabbed && (
                <div className="tabs" role="tablist">
                  {/* 手持ちを盤面に近い側（左）に置く（ドラッグで戻すときの距離を短くする） */}
                  {(['inventory', 'shop'] as const).map((key) => (
                    <button
                      key={key}
                      role="tab"
                      aria-selected={tab === key}
                      className={`tabs__tab ${tab === key ? 'is-active' : ''} ${
                        tab !== key &&
                        guideStep &&
                        (key === 'shop') === (guideStep === 'buyGear') &&
                        tutorialPart(guideStep)
                          ? 'is-guided'
                          : ''
                      }`}
                      data-drop={key === 'inventory' ? 'inventory' : undefined}
                      onClick={() => setTab(key)}
                    >
                      {t(key === 'shop' ? 'shop.title' : 'inventory.title')}
                    </button>
                  ))}
                </div>
              )}
              {(!tabbed || tab === 'inventory') && inventoryPanel}
              {(!tabbed || tab === 'shop') && shopPanel}
              {/* PC 版: 右下に工場の掲示板（今日の予定・ロケット・次の解放）。
                  盤面のパーツを選んでいる間は、同じ場所に選んだパーツの操作を出す（画面の外に押し出さない） */}
              {fit &&
                (selectedOnBoard && !tabbed ? (
                  selectionPanel
                ) : (
                  <FactoryBoard run={run} meta={state.meta} mode={mode} />
                ))}
              {debugOpen && <DebugPanel run={run} result={state.lastResult} />}
              {!tabbed && !fit && selectionPanel}
              {/* 売却エリア（盤面のパーツをドラッグして売る）。右の列の下端に固定し、スクロールしても見える */}
              <SellZone dragging={dragging !== null} refund={sellRefund} />
            </>
          )}
        </aside>
      </main>
    </div>
  );
}
