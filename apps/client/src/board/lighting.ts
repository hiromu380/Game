/**
 * 盤面の光（夜の工場を作業灯が上から照らしている見え方）
 *
 * 素材の色をそのまま並べるのではなく、「そこに当たる光」を重ねて仕上げる（桜井氏 #010「素材を描かず、光を描く」）。
 * - 作業灯の光: 盤面の上の方を暖かい色で少し明るくする（床だけに当てる。パーツより下）
 * - 周辺減光: 盤面の端ほど暗くし、視線を盤面の中央へ集める（パーツの上。信号・演出より下）
 * 光の強さ・色は config/effects.ts の lighting。見た目だけの処理で、ゲームの計算には関係しない。
 */
import { Sprite, Texture } from 'pixi.js';
import { FX_COLORS, INK } from '../assets/palette';
import { EFFECTS_CONFIG } from '../config/effects';

/** '#rrggbb' と不透明度 → CSS の rgba() */
function rgba(color: string, alpha: number): string {
  const n = parseInt(color.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** 周辺減光の色（夜の工場の暗がり。素材の輪郭線と同じ色） */
const INK_DARK = INK.outline;

/** 放射状のグラデーションを描いたテクスチャ（stops は 0〜1 の位置と CSS の色） */
function radialTexture(
  width: number,
  height: number,
  cx: number,
  cy: number,
  radius: number,
  stops: [number, string][],
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const gradient = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    for (const [at, color] of stops) gradient.addColorStop(at, color);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return Texture.from(canvas);
}

/** 作業灯の光（床に当てる。加算で重ねる） */
export function createKeyLight(width: number, height: number): Sprite {
  const c = EFFECTS_CONFIG.lighting;
  const sprite = new Sprite(
    radialTexture(width, height, width / 2, height * c.keyLightY, Math.max(width, height) * 0.75, [
      [0, rgba(FX_COLORS.workLamp, c.keyLightAlpha)],
      [1, 'rgba(0,0,0,0)'],
    ]),
  );
  sprite.blendMode = 'add';
  return sprite;
}

/** 周辺減光（盤面の端ほど暗く） */
export function createVignette(width: number, height: number): Sprite {
  const c = EFFECTS_CONFIG.lighting;
  return new Sprite(
    radialTexture(width, height, width / 2, height * 0.42, Math.hypot(width, height) * 0.58, [
      [0, 'rgba(0,0,0,0)'],
      [0.55, 'rgba(0,0,0,0)'],
      [1, rgba(INK_DARK, c.vignetteAlpha)],
    ]),
  );
}
