/**
 * 置いたパーツをドラッグしている間、指・マウスについてくるパーツの絵
 * （盤面の外まで動かせるよう、盤面の描画とは別に画面の上に重ねる）
 */
import type { PartId } from '@chain-factory/sim';
import { useEffect, useState } from 'react';
import { PART_ASSETS } from '../assets/manifest';

const SIZE = 56;

/** 手持ちへ戻す落とし先か（手持ちの一覧・手持ちのタブ） */
export function isInventoryDropZone(el: Element | null): boolean {
  return !!el?.closest('[data-panel="inventory"], [data-drop="inventory"]');
}

/** 売却の落とし先か（売却エリア。ui/SellZone.tsx） */
export function isSellDropZone(el: Element | null): boolean {
  return !!el?.closest('[data-drop="sell"]');
}

/**
 * @param hideOverBoard 盤面の上では出さない（手持ち・ショップから置くときは、盤面が置く場所の見本を出すので重ねない）
 */
export function DragGhost({
  partId,
  hideOverBoard = false,
}: {
  partId: PartId;
  hideOverBoard?: boolean;
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [overBoard, setOverBoard] = useState(false);
  /** いま重なっている落とし先（見た目を変える） */
  const [over, setOver] = useState<'inventory' | 'sell' | null>(null);
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
      const el = document.elementFromPoint(e.clientX, e.clientY);
      setOverBoard(!!el?.closest('.board-canvas'));
      setOver(isInventoryDropZone(el) ? 'inventory' : isSellDropZone(el) ? 'sell' : null);
    };
    window.addEventListener('pointermove', onMove);
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  if (!pos || (hideOverBoard && overBoard)) return null;
  return (
    <img
      className={`drag-ghost ${over ? `is-over-${over}` : ''}`}
      src={PART_ASSETS[partId].src}
      alt=""
      width={SIZE}
      height={SIZE}
      style={{ left: pos.x - SIZE / 2, top: pos.y - SIZE / 2 }}
    />
  );
}
