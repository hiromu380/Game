/**
 * メニューのボタンの音（ホバー・クリック）を画面全体にまとめて付ける
 *
 * - クリック: ゲームの操作のボタン（購入・配置・試運転など）はそれぞれの音を鳴らすので、
 *   `data-sfx="none"` の付いた要素（とその中）は鳴らさない
 * - ホバー: マウスのときだけ、別のボタンに乗ったときに1回
 */
import { audio } from './AudioEngine';

const BUTTON = 'button:not(:disabled), [role="button"]';

function soundTarget(target: EventTarget | null): HTMLElement | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>(BUTTON);
  if (!el || el.closest('[data-sfx="none"]')) return null;
  return el;
}

/** 付けた音を外す関数を返す */
export function installUiSounds(): () => void {
  let hovered: HTMLElement | null = null;
  const onOver = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const el = soundTarget(e.target);
    if (el && el !== hovered) audio.playIfReady('uiHover');
    hovered = el;
  };
  const onClick = (e: MouseEvent) => {
    if (soundTarget(e.target)) audio.play('uiClick');
  };
  document.addEventListener('pointerover', onOver);
  document.addEventListener('click', onClick, { capture: true });
  return () => {
    document.removeEventListener('pointerover', onOver);
    document.removeEventListener('click', onClick, { capture: true });
  };
}
