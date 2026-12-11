/**
 * PixiJS の盤面を React に埋め込むコンポーネント
 *
 * 描画そのものは BoardRenderer が担当し、ここでは
 * 「React の状態が変わったら BoardRenderer に伝える」ことだけを行う。
 */
import type { Score, SimResult } from '@chain-factory/sim';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../audio/AudioEngine';
import { emitShipFlight, notifyMoment, resetMoments } from '../state/playbackMoments';
import type { PlaybackSpeed } from '../playback/timeline';
import {
  BoardRenderer,
  type BoardLabels,
  type BoardRendererOptions,
  type BoardViewState,
} from './BoardRenderer';
import type { EffectSettings } from './fx/EffectsLayer';

interface Props {
  view: BoardViewState;
  /** 再生する結果（null なら再生しない）。同じオブジェクトの間は再生し直さない */
  playbackResult: SimResult | null;
  /** 再生中のシフトのノルマ（超えた瞬間を見せる） */
  quota: number | null;
  /** 再生する結果が本番か試運転か（始まりの掛け声を変える） */
  playbackMode?: 'trial' | 'commit';
  /** 撮影モードの「ピークから再生」（ピークの少し前まで早送りしてから再生する） */
  peakFirst?: boolean;
  speed: PlaybackSpeed;
  /** 再生を一時停止する（設定を開いている間など） */
  paused?: boolean;
  labels: BoardLabels;
  effectSettings: EffectSettings;
  /** キーボード・コントローラーのカーソル（マウス・タッチで操作中は null） */
  cursor?: { x: number; y: number } | null;
  onCellClick: (x: number, y: number) => void;
  onCellLongPress: (x: number, y: number) => void;
  onCellRightClick: (x: number, y: number) => void;
  onWheel: (deltaY: number) => boolean;
  onCellDragStart: BoardRendererOptions['onCellDragStart'];
  onCellDragEnd: BoardRendererOptions['onCellDragEnd'];
  onShip: (total: Score) => void;
  onPlaybackFinish: () => void;
  /** 画面側から盤面を操作する窓口を受け取る（BoardApi） */
  apiRef?: React.MutableRefObject<BoardApi | null>;
}

export interface BoardApi {
  /** 画面の座標にあるマス（一覧から盤面へのドラッグで、落とした先のマスを知るため） */
  cellAtClient: (clientX: number, clientY: number) => { x: number; y: number } | null;
  /** 再生中の演出を飛ばして結果を出す（速度の設定は変えない） */
  skipPlayback: () => void;
}

export function PixiBoard(props: Props) {
  const { view, playbackResult, speed, effectSettings, paused = false } = props;
  // ノルマは再生を始めるときにだけ読む（再生中に変わっても、やり直さない）
  const quotaRef = useRef(props.quota);
  const containerRef = useRef<HTMLDivElement>(null);
  const [renderer, setRenderer] = useState<BoardRenderer | null>(null);
  /** 再生開始時の速度（速度変更だけで再生し直さないよう ref で持つ） */
  const speedRef = useRef(speed);

  // コールバック・文言は毎回変わりうるので ref 経由で最新を参照する
  const callbacksRef = useRef(props);
  useEffect(() => {
    callbacksRef.current = props;
  });

  // 初期化と破棄（PixiJS の init は非同期なので、破棄が先に来た場合にも備える）
  useEffect(() => {
    const parent = containerRef.current;
    if (!parent) return;
    let disposed = false;
    let created: BoardRenderer | null = null;
    const labels = () => callbacksRef.current.labels;

    void BoardRenderer.create(parent, {
      onCellClick: (x, y) => callbacksRef.current.onCellClick(x, y),
      onCellLongPress: (x, y) => callbacksRef.current.onCellLongPress(x, y),
      onCellRightClick: (x, y) => callbacksRef.current.onCellRightClick(x, y),
      onWheel: (deltaY) => callbacksRef.current.onWheel(deltaY),
      onCellDragStart: (from, partId) => callbacksRef.current.onCellDragStart(from, partId),
      onCellDragEnd: (from, target, client) =>
        callbacksRef.current.onCellDragEnd(from, target, client),
      getPartName: (partId) => labels().getPartName(partId),
      formatIncome: (amount) => labels().formatIncome(amount),
      getBreakLabel: (reason) => labels().getBreakLabel(reason),
      formatChain: (count) => labels().formatChain(count),
      getCutInTitle: () => labels().getCutInTitle(),
      formatScore: (value) => labels().formatScore(value),
      formatCompact: (value) => labels().formatCompact(value),
      getQuotaCrossLabel: () => labels().getQuotaCrossLabel(),
      getQuotaMilestoneLabel: (times) => labels().getQuotaMilestoneLabel(times),
      getStartCallout: (mode) => labels().getStartCallout(mode),
      getFloorShort: (tile, params) => labels().getFloorShort(tile, params),
      getFloorDescription: (cell, params) => labels().getFloorDescription(cell, params),
      getReachedHint: () => labels().getReachedHint(),
      playSound: (key, semitones) => audio.play(key, semitones),
      onMoment: notifyMoment,
      onShipFlight: (clientX, clientY) => emitShipFlight({ clientX, clientY }),
    }).then((r) => {
      if (disposed) {
        r.destroy();
        return;
      }
      created = r;
      setRenderer(r);
      if (callbacksRef.current.apiRef) {
        callbacksRef.current.apiRef.current = {
          cellAtClient: (x, y) => r.cellAtClient(x, y),
          skipPlayback: () => r.skip(),
        };
      }
    });

    return () => {
      disposed = true;
      created?.destroy();
      setRenderer(null);
      if (callbacksRef.current.apiRef) callbacksRef.current.apiRef.current = null;
    };
  }, []);

  // 盤面・選択の反映
  useEffect(() => {
    renderer?.setState(view);
  }, [renderer, view]);

  // カーソルの反映
  const { cursor = null } = props;
  useEffect(() => {
    renderer?.setCursor(cursor);
  }, [renderer, cursor]);

  // 演出の設定の反映
  useEffect(() => {
    renderer?.setEffectSettings(effectSettings);
  }, [renderer, effectSettings]);

  // 再生の開始・終了
  // 再生を始める effect より前に、最新のノルマを覚えておく
  useEffect(() => {
    quotaRef.current = props.quota;
  }, [props.quota]);

  useEffect(() => {
    if (!renderer) return;
    // 再生の始まり・片付けで、ボルトの気分を既定に戻す
    resetMoments();
    if (!playbackResult) {
      renderer.clearPlayback();
      return;
    }
    renderer.play(
      playbackResult,
      speedRef.current,
      {
        onShip: (total) => callbacksRef.current.onShip(total),
        onFinish: () => callbacksRef.current.onPlaybackFinish(),
      },
      quotaRef.current,
      callbacksRef.current.peakFirst ?? false,
      callbacksRef.current.playbackMode ?? 'commit',
    );
  }, [renderer, playbackResult]);

  // 再生速度の変更（再生を最初からやり直さないよう、別の effect にする）
  useEffect(() => {
    speedRef.current = speed;
    renderer?.setSpeed(speed);
  }, [renderer, speed]);

  useEffect(() => {
    renderer?.setPaused(paused);
  }, [renderer, paused]);

  return <div ref={containerRef} className="board-container" />;
}
