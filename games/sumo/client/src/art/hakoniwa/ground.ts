/**
 * 箱庭の地面・塀・道をドットで描く（Canvas。にじませないよう1ドットずつの帯で塗る）
 */
import { PALETTE } from '../palette';
import { toScreen, TILE_H, TILE_W } from './grid';
import { GATE, PATH, PLOT, STREET, type Season } from './compound';

type Ctx = CanvasRenderingContext2D;

/** 色を暗く（版画の陰は 0.78） */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) =>
    Math.max(0, Math.min(255, Math.round(v * k))),
  );
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** 2色を混ぜる（t: 0 = a、1 = b） */
function mix(a: string, b: string, t: number): string {
  const p = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255];
  };
  const [x, y] = [p(a), p(b)];
  const c = x.map((v, i) => Math.round(v + (y[i]! - v) * t));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** マス目ごとに決まる小さなばらつき（0〜1。乱数を使わない） */
function hash(gx: number, gy: number): number {
  const h = Math.imul((gx * 73856093) ^ (gy * 19349663), 2654435761) >>> 0;
  return (h % 1000) / 1000;
}

/** 1マスのひし形を塗る（inset で内側に縮める） */
function diamond(ctx: Ctx, gx: number, gy: number, color: string, inset = 0): void {
  const { x, y } = toScreen(gx, gy);
  ctx.fillStyle = color;
  for (let r = inset; r < TILE_H - inset; r++) {
    const hw = (r < TILE_H / 2 ? r + 1 : TILE_H - r) * 2 - inset * 2;
    if (hw > 0) ctx.fillRect(Math.round(x - hw), Math.round(y + r), hw * 2, 1);
  }
}

/** 斜めの線にそって、縦の帯で塀を立てる。from → to は塀の足元（画面のドット） */
function wall(
  ctx: Ctx,
  from: { x: number; y: number },
  to: { x: number; y: number },
  lit: boolean,
): void {
  const height = 26;
  const k = lit ? 1 : 0.78;
  const x0 = Math.round(Math.min(from.x, to.x));
  const x1 = Math.round(Math.max(from.x, to.x));
  for (let x = x0; x <= x1; x++) {
    const t = (x - from.x) / (to.x - from.x || 1);
    const base = Math.round(from.y + (to.y - from.y) * t);
    const top = base - height;
    const post = (x - x0) % TILE_W < 2 || x === x1;
    // 瓦の笠・板・漆喰の腰・土台
    ctx.fillStyle = PALETTE.sumi;
    ctx.fillRect(x, top - 1, 1, 1);
    ctx.fillStyle = shade(PALETTE.tileDark, k);
    ctx.fillRect(x, top, 1, 3);
    ctx.fillStyle = shade(PALETTE.tile, k);
    ctx.fillRect(x, top + 3, 1, 1);
    ctx.fillStyle = shade(
      post ? PALETTE.woodDark : (x - x0) % 6 === 0 ? PALETTE.woodDark : PALETTE.wood,
      k,
    );
    ctx.fillRect(x, top + 4, 1, height - 12);
    ctx.fillStyle = shade(PALETTE.plaster, k);
    ctx.fillRect(x, base - 8, 1, 7);
    ctx.fillStyle = PALETTE.sumi;
    ctx.fillRect(x, base - 1, 1, 1);
  }
}

/** 手前の低い縁石（敷地と道・外のさかい） */
function curb(ctx: Ctx, from: { x: number; y: number }, to: { x: number; y: number }): void {
  const x0 = Math.round(Math.min(from.x, to.x));
  const x1 = Math.round(Math.max(from.x, to.x));
  for (let x = x0; x <= x1; x++) {
    const t = (x - from.x) / (to.x - from.x || 1);
    const base = Math.round(from.y + (to.y - from.y) * t);
    ctx.fillStyle = PALETTE.stone;
    ctx.fillRect(x, base - 2, 1, 2);
    ctx.fillStyle = shade(PALETTE.stone, 0.7);
    ctx.fillRect(x, base, 1, 1);
  }
}

/** 地面のはば（描く範囲のマス）。道と、まわりの草地を含む */
export const GROUND = { gx0: -12, gy0: -12, gx1: PLOT.w + 12, gy1: PLOT.d + STREET + 12 } as const;

/**
 * まだら・雪だまり（ひし形でなく、ふちの揺れた横長のかたまり）。マスの境をまたいで置くので、マス目が見えない
 * cx, cy は画面のドット。rx は横の半径（縦は半分: 斜め上から見た地面）
 */
function blob(ctx: Ctx, cx: number, cy: number, rx: number, color: string, seed: number): void {
  const ry = Math.max(1, Math.round(rx / 2));
  ctx.fillStyle = color;
  for (let r = -ry; r <= ry; r++) {
    const t = r / ry;
    const wobble = Math.round((hash(seed, r) - 0.5) * 3);
    const hw = Math.round(rx * Math.sqrt(1 - t * t)) + wobble;
    if (hw > 0) ctx.fillRect(Math.round(cx - hw + wobble / 2), Math.round(cy + r), hw * 2, 1);
  }
}

export function drawGround(ctx: Ctx, season: Season): void {
  const path = new Set(PATH.map(([x, y]) => `${x},${y}`));
  const snow = season === 'winter';
  // 秋は草が少し色づき、落ち葉が散る（庭は掃いてあるので塀ぎわだけ）
  const autumn = season === 'autumn';
  type Kind = 'plot' | 'street' | 'grass';
  const kindOf = (gx: number, gy: number): Kind =>
    gx >= 0 && gx < PLOT.w && gy >= 0 && gy < PLOT.d
      ? 'plot'
      : gy >= PLOT.d && gy < PLOT.d + STREET
        ? 'street'
        : 'grass';
  // 冬は草地が雪に覆われる（ところどころ草が出る）。庭と道は掃いてあるので、雪は塀ぎわと端に残る
  const BASE: Record<Kind, string> = {
    plot: PALETTE.earth,
    street: shade(PALETTE.earth, 0.85),
    grass: snow ? PALETTE.snow : autumn ? mix(PALETTE.grass, PALETTE.odo, 0.28) : PALETTE.grass,
  };
  // 1. 下地（マスごとに同じ色。マス目を見せない）
  for (let gy = GROUND.gy0; gy < GROUND.gy1; gy++)
    for (let gx = GROUND.gx0; gx < GROUND.gx1; gx++) diamond(ctx, gx, gy, BASE[kindOf(gx, gy)]);
  // 2. まだら・草むら・小石・雪だまり（置く場所と大きさはマスごとの値で決まる。マスの境をまたぐ）
  for (let gy = GROUND.gy0; gy < GROUND.gy1; gy++)
    for (let gx = GROUND.gx0; gx < GROUND.gx1; gx++) {
      const kind = kindOf(gx, gy);
      if (kind === 'plot' && path.has(`${gx},${gy}`)) continue;
      const v = hash(gx, gy);
      const a = hash(gx + 101, gy);
      const b = hash(gx, gy + 211);
      const c = toScreen(gx, gy);
      const x = c.x + (a - 0.5) * TILE_W * 0.9;
      const y = c.y + TILE_H / 2 + (b - 0.5) * TILE_H * 0.9;
      const seed = gx * 31 + gy;
      if (kind === 'grass' && snow) {
        // 雪の下から草がのぞく・雪のくぼみ
        if (v < 0.22) blob(ctx, x, y, 3 + Math.round(a * 6), PALETTE.grass, seed);
        else if (v > 0.85) blob(ctx, x, y, 4 + Math.round(a * 6), shade(PALETTE.snow, 0.9), seed);
      } else if (kind === 'grass') {
        if (v < 0.35) blob(ctx, x, y, 5 + Math.round(a * 9), shade(BASE.grass, 0.9), seed);
        else if (v > 0.82) {
          // 草むら: 短い縦の筋を2〜3本
          ctx.fillStyle = PALETTE.foliage;
          for (let k = 0; k < 3; k++)
            ctx.fillRect(Math.round(x) + k * 2 - 2, Math.round(y) - (k % 2), 1, 2);
        }
      } else if (kind === 'street') {
        if (v < 0.4) blob(ctx, x, y, 4 + Math.round(a * 8), shade(PALETTE.earth, 0.8), seed);
      } else {
        if (v < 0.3) blob(ctx, x, y, 4 + Math.round(a * 7), shade(PALETTE.earth, 0.95), seed);
        else if (v > 0.9) {
          ctx.fillStyle = PALETTE.stone;
          ctx.fillRect(Math.round(x), Math.round(y), 2, 1);
        }
      }
      if (autumn && (kind === 'grass' || gx <= 1 || gy <= 1) && hash(gx + 5, gy + 9) < 0.45) {
        // 落ち葉: 紅と山吹の小さな点を2〜3枚
        for (let k = 0; k < 3; k++) {
          const lx = Math.round(x + (hash(gx + k, gy + 17) - 0.5) * 12);
          const ly = Math.round(y + (hash(gx, gy + k + 23) - 0.5) * 6);
          ctx.fillStyle = k % 2 ? PALETTE.odo : PALETTE.beni;
          ctx.fillRect(lx, ly, 2, 1);
        }
      }
      if (snow && kind !== 'grass') {
        // 掃いた庭・道に残る雪: 塀ぎわ（奥の2辺）に寄せて厚く、ほかは薄く小さく
        const nearWall = kind === 'plot' && (gx <= 1 || gy <= 1);
        const amount = kind === 'street' ? 0.12 : nearWall ? 0.9 : 0.18;
        if (hash(gx + 7, gy + 13) < amount) {
          const rx = nearWall ? 8 + Math.round(a * 8) : 3 + Math.round(a * 4);
          blob(ctx, x + 1, y + 1, rx, shade(PALETTE.snow, 0.88), seed + 1);
          blob(ctx, x, y, rx, PALETTE.snow, seed + 1);
        }
      }
    }
  // 3. 敷石（雪の上でも見えるように最後に）
  for (const [gx, gy] of PATH) {
    diamond(ctx, gx, gy, shade(PALETTE.stone, 0.75), 1);
    diamond(ctx, gx, gy, PALETTE.stone, 2);
  }
  // 奥の2辺の塀（右上の辺は日が当たる、左上の辺は陰）
  wall(ctx, toScreen(0, 0), toScreen(0, PLOT.d), false);
  wall(ctx, toScreen(0, 0), toScreen(PLOT.w, 0), true);
  // 手前の縁石（門のところはあける）
  curb(ctx, toScreen(0, PLOT.d), toScreen(GATE.gx, PLOT.d));
  curb(ctx, toScreen(GATE.gx + GATE.w, PLOT.d), toScreen(PLOT.w, PLOT.d));
  curb(ctx, toScreen(PLOT.w, 0), toScreen(PLOT.w, PLOT.d));
}

/** 地面の画面上の外枠（描く範囲） */
export function groundBounds(): { x0: number; y0: number; x1: number; y1: number } {
  const corners = [
    toScreen(GROUND.gx0, GROUND.gy0),
    toScreen(GROUND.gx1, GROUND.gy0),
    toScreen(GROUND.gx0, GROUND.gy1),
    toScreen(GROUND.gx1, GROUND.gy1),
  ];
  return {
    x0: Math.min(...corners.map((c) => c.x)) - TILE_W / 2,
    y0: Math.min(...corners.map((c) => c.y)) - 30,
    x1: Math.max(...corners.map((c) => c.x)) + TILE_W / 2,
    y1: Math.max(...corners.map((c) => c.y)) + TILE_H,
  };
}
