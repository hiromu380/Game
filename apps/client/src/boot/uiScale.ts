/**
 * 大きな画面（2560×1440 など）で、画面全体を拡大して表示する
 *
 * PC 版のレイアウトは 1920×1080 を基準に作っているので、それより大きな画面では文字・ボタン・盤面が
 * 相対的に小さく見える。基準より大きいぶんだけ、ページ全体を CSS の zoom で拡大する（上限あり）。
 * 横長の画面（PC 版のレイアウト）のときだけ使い、スマホ・タブレットの縦画面では拡大しない。
 * 画面の高さに合わせる指定は vh・dvh を直接使わず、styles.css の --vh（拡大のぶんを割り戻した値）を使う。
 */
import { LAYOUT } from '../config/layout';

/** 画面の大きさ（CSS px）から拡大率を決める。基準以下なら 1（拡大しない） */
export function uiScaleFor(width: number, height: number): number {
  const { baseWidth, baseHeight, max, step } = LAYOUT.uiScale;
  const raw = Math.min(width / baseWidth, height / baseHeight);
  if (raw <= 1) return 1;
  // 0.05 刻みに切り捨てる（浮動小数の端数を残さない）
  return Math.min(max, Math.round(Math.floor(raw / step + 1e-9) * step * 100) / 100);
}

export function installUiScale(): void {
  const fit = window.matchMedia(LAYOUT.fitQuery);
  const root = document.documentElement;
  const apply = () => {
    const scale = fit.matches ? uiScaleFor(window.innerWidth, window.innerHeight) : 1;
    root.style.zoom = scale === 1 ? '' : String(scale);
    // 拡大の中では画面の高さの単位（vh・dvh）が拡大前のまま掛け算されるので、割り戻した値を渡す（styles.css の --vh）
    if (scale === 1) root.style.removeProperty('--vh');
    else root.style.setProperty('--vh', `${window.innerHeight / scale / 100}px`);
  };
  apply();
  window.addEventListener('resize', apply);
  fit.addEventListener('change', apply);
}
