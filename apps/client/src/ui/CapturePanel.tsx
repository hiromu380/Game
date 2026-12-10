/**
 * 撮影モード（ストア用のスクリーンショット・動画を撮るための開発用パネル）
 *
 * VITE_CAPTURE=1 でビルドしたときだけ組み込む（App.tsx。通常のビルドでは読み込まれない）。
 * - UI の表示: 全部 / 最小限（盤面と HUD だけ）/ なし（盤面だけ）
 * - 再生速度: 0.25×〜2×（スローで撮る）
 * - 盤面の書き出し・読み込み（JSON）と、指定したシードでの本番: 見栄えの良い連鎖を何度でも再現する
 * - 規模別の盤面（小・中・大・特大。config/capturePresets.ts）と「ピークから再生」: 連鎖演出の確認・録画
 * - 共有カードの確認: 今の盤面・結果で、結果画面の共有カードを出す
 * パネル自体は C キーで出し入れする（撮影時は隠す）。画面の大きさはブラウザ・撮影ツール側で決める
 * （例: Playwright の viewport 1920×1080。docs/ops/store-assets.md）
 */
import {
  FLOOR_TILE_IDS,
  PART_IDS,
  type Board,
  type FloorLayer,
  type PartId,
} from '@chain-factory/sim';
import { useEffect, useState } from 'react';
import { CAPTURE_PRESETS, type CapturePresetKey } from '../config/capturePresets';
import { useI18n } from '../i18n';
import type { PlaybackSpeed } from '../playback/timeline';

export type CaptureUi = 'full' | 'minimal' | 'none';

interface Props {
  board: Board;
  /** 今のシフトの床（書き出しに含める） */
  floor: FloorLayer;
  ui: CaptureUi;
  speed: PlaybackSpeed;
  onUiChange: (ui: CaptureUi) => void;
  onSpeedChange: (speed: PlaybackSpeed) => void;
  /** 盤面を読み込む（floor があれば、その日の床も差し替える） */
  onLoadBoard: (board: Board, floor?: FloorLayer) => void;
  /** ピークの少し前から再生する（最初の2秒で山場を見せる録画用） */
  peakFirst: boolean;
  onPeakFirstChange: (value: boolean) => void;
  onCommit: (seed: number) => void;
  /** 今の盤面で共有カードの見た目を確かめる */
  onPreviewShare: () => void;
  /** ロケットの打ち上げ場面だけを再生する（トレーラーの撮影用） */
  onPreviewLaunch: () => void;
}

/**
 * 書き出した JSON を盤面として読む。形が違えば null（盤面の大きさは今のランと同じであること）。
 * floor があれば床も読む（床の種類と置き場所の形を確かめる）
 */
export function parseBoard(
  text: string,
  width: number,
  height: number,
): { board: Board; floor?: FloorLayer } | null {
  try {
    const raw = JSON.parse(text) as Partial<Board> & { floor?: unknown };
    if (raw.width !== width || raw.height !== height || !Array.isArray(raw.cells)) return null;
    if (raw.cells.length !== width * height) return null;
    const ok = raw.cells.every(
      (c) =>
        c === null ||
        (typeof c === 'object' &&
          PART_IDS.includes(c.id as PartId) &&
          [0, 1, 2, 3].includes(c.dir as number)),
    );
    if (!ok) return null;
    const board: Board = { width, height, cells: raw.cells };
    if (raw.floor === undefined) return { board };
    const floor = raw.floor;
    const floorOk =
      Array.isArray(floor) &&
      floor.length === width * height &&
      floor.every(
        (c) =>
          c === null ||
          (typeof c === 'object' &&
            FLOOR_TILE_IDS.includes((c as { tile: never }).tile) &&
            ['stage', 'boss', 'event', 'bonus'].includes((c as { source: string }).source)),
      );
    return floorOk ? { board, floor: floor as FloorLayer } : null;
  } catch {
    return null;
  }
}

const SPEEDS: PlaybackSpeed[] = [0.25, 0.5, 1, 2];

export function CapturePanel(props: Props) {
  const { t } = useI18n();
  const [open, setOpen] = useState(true);
  const [text, setText] = useState('');
  const [seed, setSeed] = useState('1');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === 'c' &&
        !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)
      ) {
        setOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!open) return null;
  const load = () => {
    const parsed = parseBoard(text, props.board.width, props.board.height);
    if (parsed) props.onLoadBoard(parsed.board, parsed.floor);
    setMessage(t(parsed ? 'capture.loaded' : 'capture.invalid'));
  };

  return (
    <aside className="capture">
      <strong>{t('capture.title')}</strong>
      <div className="button-row">
        {(['full', 'minimal', 'none'] as const).map((ui) => (
          <button
            key={ui}
            className={props.ui === ui ? 'button--primary' : ''}
            onClick={() => props.onUiChange(ui)}
          >
            {t(`capture.ui.${ui}`)}
          </button>
        ))}
      </div>
      <div className="button-row">
        {SPEEDS.map((s) => (
          <button
            key={s}
            className={props.speed === s ? 'button--primary' : ''}
            onClick={() => props.onSpeedChange(s)}
          >
            {s}x
          </button>
        ))}
      </div>
      <div className="button-row">
        <button onClick={() => setText(JSON.stringify({ ...props.board, floor: props.floor }))}>
          {t('capture.export')}
        </button>
        <button onClick={load}>{t('capture.import')}</button>
      </div>
      <div className="button-row">
        {(Object.keys(CAPTURE_PRESETS) as CapturePresetKey[]).map((key) => (
          <button
            key={key}
            onClick={() => {
              const preset = CAPTURE_PRESETS[key];
              const ok =
                preset.board.width === props.board.width &&
                preset.board.height === props.board.height;
              // 床の指定がない見本は、床を空にして読む（2日目以降の使用不可マスと重ならないように）
              const floor =
                preset.floor ??
                Array.from({ length: preset.board.width * preset.board.height }, () => null);
              if (ok) props.onLoadBoard(preset.board, floor);
              setMessage(t(ok ? 'capture.loaded' : 'capture.invalid'));
            }}
          >
            {t(`capture.preset.${key}`)}
          </button>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={props.peakFirst}
          onChange={(e) => props.onPeakFirstChange(e.target.checked)}
        />
        {t('capture.peakFirst')}
      </label>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} />
      <div className="button-row">
        <input value={seed} onChange={(e) => setSeed(e.target.value)} size={10} />
        <button onClick={() => props.onCommit(Number(seed) >>> 0)}>
          {t('capture.commitWithSeed')}
        </button>
      </div>
      <button onClick={props.onPreviewShare}>{t('capture.shareCard')}</button>
      <button onClick={props.onPreviewLaunch}>{t('capture.launch')}</button>
      {message && <small>{message}</small>}
    </aside>
  );
}
