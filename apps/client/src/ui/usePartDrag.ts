/**
 * 手持ち・ショップのパーツを、マウスで盤面へドラッグする（PC の操作）
 *
 * - 押してから一定の距離（INPUT_CONFIG.dragThresholdPx）動かしたらドラッグを始める。動かさなければふつうのクリック
 * - 落とした場所の判定と、置く・買って置く処理は呼び出し側（App.tsx）が行う
 * - タッチでは使わない（一覧のスクロールと取り合わないように。スマホは「選んで盤面をタップ」で置く）
 */
import type { PartId } from '@chain-factory/sim';
import { useCallback, useEffect, useRef, useState } from 'react';
import { INPUT_CONFIG } from '../config/input';

export type PartDragSource =
  { kind: 'inventory'; partId: PartId } | { kind: 'shop'; partId: PartId; offerIndex: number };

export interface PartDragHandlers {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  onClickCapture: (e: React.MouseEvent<HTMLElement>) => void;
  onDragStart: (e: React.DragEvent<HTMLElement>) => void;
}

/** 一覧の項目に付ける（enabled が false の項目はドラッグできない） */
export type PartDragBind = (source: PartDragSource, enabled: boolean) => PartDragHandlers;

interface Options {
  onStart: (source: PartDragSource) => void;
  onDrop: (source: PartDragSource, client: { x: number; y: number }) => void;
}

export function usePartDrag(options: Options): {
  dragging: PartDragSource | null;
  bind: PartDragBind;
} {
  const [dragging, setDragging] = useState<PartDragSource | null>(null);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });
  /** ドラッグのあとに来るクリックを無視する（押した項目を買う・選ぶ処理を走らせない） */
  const suppressClick = useRef(false);
  const cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);

  const bind = useCallback<PartDragBind>(
    (source, enabled) => ({
      onPointerDown: (e) => {
        if (!enabled || e.pointerType !== 'mouse' || e.button !== 0) return;
        cleanup.current?.();
        const startX = e.clientX;
        const startY = e.clientY;
        let active = false;
        const onMove = (ev: PointerEvent) => {
          if (active) return;
          if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < INPUT_CONFIG.dragThresholdPx)
            return;
          active = true;
          setDragging(source);
          optionsRef.current.onStart(source);
        };
        const onUp = (ev: PointerEvent) => {
          stop();
          if (!active) return;
          suppressClick.current = true;
          // クリックが来なかった（別の場所で離した）ときに、次のクリックまで無視しないよう戻す
          setTimeout(() => (suppressClick.current = false), 0);
          setDragging(null);
          optionsRef.current.onDrop(source, { x: ev.clientX, y: ev.clientY });
        };
        const stop = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', stop);
          cleanup.current = null;
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', stop);
        cleanup.current = stop;
      },
      onClickCapture: (e) => {
        if (!suppressClick.current) return;
        suppressClick.current = false;
        e.preventDefault();
        e.stopPropagation();
      },
      // 絵（img）をブラウザのドラッグで持ち出さない
      onDragStart: (e) => e.preventDefault(),
    }),
    [],
  );

  return { dragging, bind };
}
