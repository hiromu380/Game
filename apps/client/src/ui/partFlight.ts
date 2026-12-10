/**
 * 買ったパーツが、ショップから手持ちの一覧へ飛んでいく（どこに入ったかを目で追えるように）
 *
 * ショップのボタンのアイコンを複製して画面の上を動かし、手持ちの同じパーツの枠に着いたら枠を弾ませる。
 * 手持ちの枠は買ったあとに描かれるので、次の描画を待ってから探す。
 * 演出の強さ「最小」と、OS の「動きを減らす」設定では何もしない。
 */
import type { PartId } from '@chain-factory/sim';
import { EFFECTS_CONFIG, type EffectStrength } from '../config/effects';

export function flyPartToInventory(from: HTMLElement, partId: PartId, strength: EffectStrength) {
  if (strength === 'minimal') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const icon = from.querySelector<HTMLImageElement>('img.part-icon');
  if (!icon) return;
  const start = icon.getBoundingClientRect();
  if (start.width === 0) return;
  const clone = icon.cloneNode(true) as HTMLImageElement;
  clone.className = 'part-flight';
  Object.assign(clone.style, {
    left: `${start.left}px`,
    top: `${start.top}px`,
    width: `${start.width}px`,
    height: `${start.height}px`,
  });

  // 買ったあとの描画（手持ちに枠ができる）を待ってから飛ばす
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        `[data-panel="inventory"] [data-part-tip="${partId}"]`,
      );
      const targetIcon = target?.querySelector<HTMLElement>('img.part-icon') ?? target;
      const end = targetIcon?.getBoundingClientRect();
      if (!target || !end || end.width === 0) return;
      document.body.appendChild(clone);
      const dx = end.left + end.width / 2 - (start.left + start.width / 2);
      const dy = end.top + end.height / 2 - (start.top + start.height / 2);
      const scale = end.width / start.width;
      const ms = EFFECTS_CONFIG.partFlightMs;
      const flight = clone.animate(
        [
          { transform: 'translate(0, 0) scale(1)', opacity: 1 },
          { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 60}px) scale(1.25)`, offset: 0.45 },
          { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 1 },
        ],
        { duration: ms, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
      );
      flight.onfinish = () => {
        clone.remove();
        target.classList.remove('is-landed');
        // 付け直してもアニメーションが最初から動くように、一度レイアウトを読む
        void target.offsetWidth;
        target.classList.add('is-landed');
        window.setTimeout(() => target.classList.remove('is-landed'), 400);
      };
      flight.oncancel = () => clone.remove();
    }),
  );
}
