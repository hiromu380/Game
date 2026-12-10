/**
 * ゲーム画面のキーボード・コントローラー操作（盤面のカーソルと、ショップ・手持ちの一覧）
 *
 * - 盤面: 方向でカーソルを動かす。決定 = 置く・選ぶ（マウスのクリックと同じ）、X = 回転、B = 選択解除、
 *   Y = 試運転、Start = 本番
 * - L / R: ショップ・手持ちの一覧へ移る（タブ表示ならタブも切り替える）。一覧の中は上下で選び、決定で押す。
 *   手持ちのパーツを選んだら盤面へ戻る（そのまま置けるように）。B で盤面へ戻る
 * - 再生中: 決定で演出を飛ばす。再生が終わっていれば結果を閉じる
 * active が false（ダイアログが開いている・ラン終了画面）のときは何もしない（メニューの操作に任せる）
 */
import { useEffect, useRef, useState } from 'react';
import type { ControlAction } from '../config/controls';
import { addControlHandler, isKeyboardFocus } from './controls';
import { focusables, menuScope, nearestInDirection } from './menuNavigation';

type Panel = 'shop' | 'inventory';

export interface GameControlOptions {
  active: boolean;
  width: number;
  height: number;
  /** 再生中（または結果の表示中） */
  playing: boolean;
  /** 再生が終わって結果を表示している */
  playbackFinished: boolean;
  onPlace: (x: number, y: number) => void;
  onDeselect: () => void;
  onRotate: () => void;
  /** カーソルのマスのパーツを手持ちに戻す（そのまま置き直せる） */
  onPickUp: (x: number, y: number) => void;
  onTrial: () => void;
  onCommit: () => void;
  onUndo: () => void;
  /** ショップの品ぞろえを引き直す */
  onReroll: () => void;
  onClosePlayback: () => void;
  /** 試運転の結果が出ているとき: 閉じて次の試運転を始める（試運転の結果でなければ null） */
  onRetryTrial: (() => void) | null;
  /** 試運転の結果が出ているとき: 閉じて本番へ（試運転の結果でなければ null） */
  onCommitFromTrial: (() => void) | null;
  /** 再生中の演出を飛ばす（決定ボタン） */
  onSkipPlayback: () => void;
  /** 再生を一時停止する（本番・メニューのボタン。設定を開いて止める） */
  onPausePlayback: () => void;
  /** 一覧へ移るとき（タブ表示ならそのタブにする） */
  onShowPanel: (panel: Panel) => void;
}

const MOVES: Partial<Record<ControlAction, [number, number]>> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

function panelOf(el: Element | null): Panel | null {
  const panel = el?.closest('[data-panel]')?.getAttribute('data-panel');
  return panel === 'shop' || panel === 'inventory' ? panel : null;
}

/** 一覧の最初のボタンにフォーカスする（タブの切り替えで描き直されるのを待つ） */
function focusPanel(panel: Panel) {
  requestAnimationFrame(() => {
    const scope = document.querySelector(`[data-panel="${panel}"]`);
    if (!scope) return;
    const items = focusables(scope);
    (items.find((el) => el.classList.contains('item-button')) ?? items[0])?.focus();
  });
}

/** キー・コントローラーの操作でフォーカスしたボタンか（盤面・一覧の外。マウスで押したあとのフォーカスは含めない） */
function isNavigatedButton(el: Element | null): el is HTMLElement {
  return isKeyboardFocus(el) && el.matches('button, a[href], input, select');
}

export function useGameControls(options: GameControlOptions): { x: number; y: number } {
  const [cursor, setCursor] = useState({ x: 0, y: 0 });
  // ハンドラーは1回だけ登録し、最新の状態は ref から読む
  const ref = useRef({ options, cursor });
  useEffect(() => {
    ref.current = { options, cursor };
  });

  useEffect(
    () =>
      addControlHandler((action) => {
        const { options: o, cursor: c } = ref.current;
        // 画面の上のダイアログ（パーツの一覧など、画面側が知らないものも含む）はメニューの操作に任せる
        if (!o.active || menuScope() !== document) return false;

        if (o.playing) {
          if (action === 'confirm') {
            if (o.playbackFinished) o.onClosePlayback();
            else o.onSkipPlayback();
            return true;
          }
          if (action === 'trial' && o.playbackFinished && o.onRetryTrial) {
            o.onRetryTrial();
            return true;
          }
          if (action === 'commit' && o.playbackFinished && o.onCommitFromTrial) {
            o.onCommitFromTrial();
            return true;
          }
          if ((action === 'commit' || action === 'menu') && !o.playbackFinished) {
            o.onPausePlayback();
            return true;
          }
          // 再生中の操作は受け付けない（メニュー側にも渡さない）
          return action !== 'cancel';
        }

        const active = document.activeElement;
        const panel = panelOf(active);
        // 盤面と一覧のほかのボタン（ヘッダー・ガイド・試運転/本番など）にキー・コントローラーで移ってきたとき:
        // 方向で画面の中のボタンを移り、決定で押し、取り消しで盤面に戻る
        // （マウスで押したあとに残ったフォーカスは対象にしない。盤面のカーソルを動かせるように）
        if (!panel && isNavigatedButton(active)) {
          const dir = MOVES[action];
          if (dir) {
            const next = nearestInDirection(
              active.getBoundingClientRect(),
              focusables(document)
                .filter((el) => el !== active)
                .map((el) => ({ el, rect: el.getBoundingClientRect() })),
              dir,
            );
            next?.focus();
            return true;
          }
          if (action === 'confirm') {
            active.click();
            return true;
          }
          if (action === 'cancel') {
            active.blur();
            return true;
          }
        }
        if (action === 'menu') {
          const header = document.querySelector('.app-header');
          (header ? focusables(header) : [])
            .find((el) => !el.classList.contains('app-header__home'))
            ?.focus();
          return true;
        }
        // 一覧の中も同じ（マウスで押したあとは、取り消しで選択を解除し、方向で盤面のカーソルを動かす）
        if (panel && isNavigatedButton(active)) {
          const dir = MOVES[action];
          if (dir) {
            const scope = document.querySelector(`[data-panel="${panel}"]`)!;
            const next = nearestInDirection(
              active.getBoundingClientRect(),
              focusables(scope)
                .filter((el) => el !== active)
                .map((el) => ({ el, rect: el.getBoundingClientRect() })),
              dir,
            );
            next?.focus();
            return true;
          }
          if (action === 'confirm') {
            active.click();
            // 手持ちのパーツを選んだら盤面へ（続けて置けるように）
            if (panel === 'inventory') active.blur();
            return true;
          }
          if (action === 'cancel') {
            active.blur();
            return true;
          }
        }

        const move = MOVES[action];
        if (move) {
          setCursor({
            x: Math.min(o.width - 1, Math.max(0, c.x + move[0])),
            y: Math.min(o.height - 1, Math.max(0, c.y + move[1])),
          });
          return true;
        }
        switch (action) {
          case 'confirm':
            o.onPlace(c.x, c.y);
            return true;
          case 'cancel':
            o.onDeselect();
            return true;
          case 'rotate':
            o.onRotate();
            return true;
          case 'pickUp':
            o.onPickUp(c.x, c.y);
            return true;
          case 'trial':
            o.onTrial();
            return true;
          case 'commit':
            o.onCommit();
            return true;
          case 'undo':
            o.onUndo();
            return true;
          case 'reroll':
            o.onReroll();
            return true;
          case 'shop':
          case 'inventory':
            o.onShowPanel(action);
            focusPanel(action);
            return true;
        }
        return false;
      }),
    [],
  );

  // 盤面が小さくなった（別のランに移った）ときにカーソルをはみ出させない
  const x = Math.min(cursor.x, options.width - 1);
  const y = Math.min(cursor.y, options.height - 1);
  return { x, y };
}
