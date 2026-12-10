/**
 * 盤面に置く表示オブジェクトの生成（パーツ・信号・床）
 *
 * ここは「見た目を作る」だけで、ゲームの計算はしない。
 * 倍率などの数値は sim パッケージの関数・ルールから受け取って表示する。
 */
import type { Dir4, FloorCell, Part, PartBadge, Score } from '@chain-factory/sim';
import {
  BitmapText,
  Container,
  Graphics,
  GraphicsContext,
  Sprite,
  Text,
  Texture,
  TilingSprite,
} from 'pixi.js';
import { BOARD_THEME, PART_ASSETS } from '../assets/manifest';
import { EFFECTS_CONFIG } from '../config/effects';
import { BOARD_PADDING, CELL_SIZE } from './layout';
import type { BoardTextures, PartTextures } from './textures';
import { destroyTree } from './destroy';

/** パーツ画像の表示サイズ（マスに対する割合） */
export const PART_DISPLAY_SIZE = Math.round(CELL_SIZE * 0.78);

// -----------------------------------------------------------------------------
// パーツ
// -----------------------------------------------------------------------------

/**
 * 矢印バッジで向きを示すパーツの出力方向。
 * 画像自体が向きを表すパーツ（コンベア・分岐器）や、向きに意味がないパーツは空
 */
function arrowDirs(part: Part): Dir4[] {
  if (PART_ASSETS[part.id].rotates) return [];
  switch (part.id) {
    case 'barrel':
    case 'junkbot':
    case 'dock':
    case 'reflector':
    case 'oiler':
      return [];
    default:
      return [part.dir];
  }
}

/** 向きを示す矢印（マスの縁に置く） */
function createArrow(dir: Dir4): Graphics {
  const arrow = new Graphics()
    .poly([0, -9, 9, 5, -9, 5])
    .fill(BOARD_THEME.arrowFill)
    .stroke({ width: 2.5, color: BOARD_THEME.arrowStroke, join: 'round' });
  const angle = (dir * Math.PI) / 2;
  const offset = CELL_SIZE * 0.4;
  arrow.position.set(Math.sin(angle) * offset, -Math.cos(angle) * offset);
  arrow.rotation = angle;
  return arrow;
}

/** 倍率などを示す小さなバッジ（例: ×2） */
function createBadge(text: string): Container {
  const badge = new Container();
  const label = new Text({
    text,
    style: { fill: BOARD_THEME.badgeText, fontSize: 13, fontWeight: '900' },
  });
  label.anchor.set(0.5);
  const w = Math.max(22, label.width + 8);
  badge.addChild(
    new Graphics()
      .roundRect(-w / 2, -9.5, w, 19, 9.5)
      .fill(BOARD_THEME.badgeFill)
      .stroke({ width: 2, color: BOARD_THEME.badgeText }),
    label,
  );
  return badge;
}

/**
 * パーツの影（床に落ちる楕円）の絵。全部のパーツで共有する
 * （図形のまま描くと、毎フレーム楕円の頂点をパーツの数だけ並べ直すので、絵にして四角1枚で描く）
 */
const SHADOW_SCALE = 2;
let shadowTexture: Texture | null = null;
function partShadowTexture(): Texture {
  if (shadowTexture) return shadowTexture;
  const rx = PART_DISPLAY_SIZE * 0.42 * SHADOW_SCALE;
  const ry = PART_DISPLAY_SIZE * 0.14 * SHADOW_SCALE;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(rx * 2) + 2;
  canvas.height = Math.ceil(ry * 2) + 2;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = `rgba(0, 0, 0, ${EFFECTS_CONFIG.lighting.partShadowAlpha})`;
    ctx.beginPath();
    ctx.ellipse(canvas.width / 2, canvas.height / 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  shadowTexture = Texture.from(canvas);
  return shadowTexture;
}

function createPartShadow(): Sprite {
  const o = EFFECTS_CONFIG.lighting.partShadowOffset;
  const shadow = new Sprite(partShadowTexture());
  shadow.anchor.set(0.5);
  shadow.scale.set(1 / SHADOW_SCALE);
  shadow.position.set(o.x, PART_DISPLAY_SIZE * 0.36 + o.y);
  return shadow;
}

/**
 * パーツの表示（中心が原点）
 * @param badge 効果量バッジ（×2 や +3。置き場所で決まる効果を持つパーツのみ）
 */
export function createPartView(
  part: Part,
  textures: PartTextures,
  badge: PartBadge | null,
): Container {
  const view = new Container();

  // 床に落ちる影（作業灯は上から当たるので、少し右下にずらした楕円）
  view.addChild(createPartShadow());
  // パーツの本体（回転・発動の動き・待機中の動きは、この入れ物ごと動かす）
  const body = new Container();
  body.label = 'sprite';
  if (PART_ASSETS[part.id].rotates) body.rotation = (part.dir * Math.PI) / 2;
  // 厚み: 同じ絵を暗く塗って右下にずらし、本体の下に敷く（上から光が当たった置物に見せる）。
  // ずらす向きは画面上で右下になるよう、本体の回転を打ち消して決める
  const { partDepth: d, partDepthAlpha } = EFFECTS_CONFIG.lighting;
  const cos = Math.cos(-body.rotation);
  const sin = Math.sin(-body.rotation);
  const depth = new Sprite(textures[part.id]);
  depth.anchor.set(0.5);
  depth.width = PART_DISPLAY_SIZE;
  depth.height = PART_DISPLAY_SIZE;
  depth.tint = BOARD_THEME.partDepth;
  depth.alpha = partDepthAlpha;
  depth.position.set(d.x * cos - d.y * sin, d.x * sin + d.y * cos);
  const sprite = new Sprite(textures[part.id]);
  sprite.anchor.set(0.5);
  sprite.width = PART_DISPLAY_SIZE;
  sprite.height = PART_DISPLAY_SIZE;
  body.addChild(depth, sprite);
  view.addChild(body);

  for (const dir of arrowDirs(part)) view.addChild(createArrow(dir));

  if (badge) {
    const label = createBadge(`${badge.kind === 'mul' ? '×' : '+'}${badge.value}`);
    label.label = 'badge';
    // ギアは歯車の中央、それ以外は左下（向きの矢印と重ならない位置）に置く
    if (part.id !== 'gear') label.position.set(-CELL_SIZE * 0.24, CELL_SIZE * 0.3);
    view.addChild(label);
  }
  return view;
}

// -----------------------------------------------------------------------------
// 信号
// -----------------------------------------------------------------------------

/** 値の桁数に応じた段階（0〜）。大きな値ほど大きく派手に見せる */
export function valueTier(value: Score): number {
  return Math.min(value.toString().length - 1, BOARD_THEME.signalTiers.length - 1);
}

/**
 * 信号（値つきの光る玉）
 * 大きな連鎖では1 tick に何十個も出入りするので、作っては捨てずに使い回す（SignalViewPool）
 */
export class SignalView extends Container {
  /**
   * 使い回すたびに増える番号。前の持ち主に向けたトゥイーンが、使い回した後の表示を触らないよう、
   * トゥイーン側は作ったときの番号と比べてから動かす
   */
  generation = 0;
  /** 貸し出し中か（二重に返さないため） */
  inUse = false;
  /**
   * 値の表示。数字・単位の文字は1度だけ絵にして使い回す（BitmapText）。
   * 普通の Text だと値が変わるたびに文字を描き直して転送し直すので、大きな連鎖で重くなる
   */
  readonly valueText: BitmapText;

  constructor(
    readonly tier: number,
    glow: GraphicsContext,
    core: GraphicsContext,
  ) {
    super();
    this.valueText = new BitmapText({
      text: '',
      style: { fill: BOARD_THEME.signalText, fontSize: 12 + tier, fontWeight: '900' },
    });
    this.valueText.anchor.set(0.5);
    this.addChild(new Graphics(glow), new Graphics(core), this.valueText);
  }
}

/**
 * 信号の表示の使い回し。玉の形（外側の光・本体）は段階ごとに1つだけ作って全部の信号で共有し、
 * 表示オブジェクトは返してもらって次の信号に使う
 */
export class SignalViewPool {
  private readonly shapes: { glow: GraphicsContext; core: GraphicsContext }[];
  private readonly free: SignalView[][];

  constructor(private readonly formatCompact: (value: Score) => string) {
    this.shapes = BOARD_THEME.signalTiers.map((color, tier) => {
      const radius = 13 + tier * 2.5;
      return {
        // 外側の光
        glow: new GraphicsContext().circle(0, 0, radius + 7).fill({ color, alpha: 0.3 }),
        core: new GraphicsContext()
          .circle(0, 0, radius)
          .fill(color)
          .stroke({ width: 2, color: 0xffffff, alpha: 0.8 }),
      };
    });
    this.free = this.shapes.map(() => []);
  }

  /** 値に合った見た目の信号を1つ取り出す（位置・表示は呼び出し側で決める） */
  acquire(value: Score): SignalView {
    const tier = valueTier(value);
    const shape = this.shapes[tier]!;
    const view = this.free[tier]!.pop() ?? new SignalView(tier, shape.glow, shape.core);
    view.inUse = true;
    view.valueText.text = this.formatCompact(value);
    view.alpha = 1;
    view.scale.set(1);
    view.visible = true;
    return view;
  }

  /** 使い終わった信号を返す（返した後は、古いトゥイーンから触られない） */
  release(view: SignalView): void {
    if (!view.inUse) return;
    view.inUse = false;
    view.generation++;
    view.removeFromParent();
    this.free[view.tier]!.push(view);
  }

  destroy(): void {
    for (const list of this.free) for (const view of list) destroyTree(view);
    for (const shape of this.shapes) {
      shape.glow.destroy();
      shape.core.destroy();
    }
  }
}

// -----------------------------------------------------------------------------
// 床
// -----------------------------------------------------------------------------

/** 床タイルの選び方（マスの位置から決まる。無地がほとんどで、鋲は時々・汚れはまれ） */
function floorVariant(x: number, y: number): number {
  // 整数ハッシュ（行や列でそろわないよう、x と y を混ぜてからかき混ぜる）
  let h = Math.imul(x * 31 + y * 17 + 7, 0x9e3779b1);
  h ^= h >>> 13;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 16;
  const n = (h >>> 0) % 16;
  return n < 12 ? 0 : n < 15 ? 1 : 2;
}

/**
 * 床（タイル）とハザード柄の枠。素材は assets/board/（art/board.ts）
 * 枠は角4つ＋辺4本（辺は柄を並べてつなぐ）なので、どの盤面サイズでも同じ見た目になる
 */
export function createFloor(width: number, height: number, textures: BoardTextures): Container {
  const floor = new Container();
  const innerW = width * CELL_SIZE;
  const innerH = height * CELL_SIZE;
  const outerW = innerW + BOARD_PADDING * 2;
  const outerH = innerH + BOARD_PADDING * 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = new Sprite(textures.floors[floorVariant(x, y)]);
      tile.position.set(BOARD_PADDING + x * CELL_SIZE, BOARD_PADDING + y * CELL_SIZE);
      tile.setSize(CELL_SIZE, CELL_SIZE);
      // 市松模様: 1マスおきに少しだけ暗くする
      if ((x + y) % 2 === 1) tile.tint = 0xeeeeee;
      floor.addChild(tile);
    }
  }

  // 辺: 上・右・下・左の順に、素材（上辺の向き）を 90 度ずつ回して置く
  const half = BOARD_PADDING / 2;
  const edges = [
    { x: outerW / 2, y: half, length: innerW, angle: 0 },
    { x: outerW - half, y: outerH / 2, length: innerH, angle: 90 },
    { x: outerW / 2, y: outerH - half, length: innerW, angle: 180 },
    { x: half, y: outerH / 2, length: innerH, angle: 270 },
  ];
  for (const e of edges) {
    const edge = new TilingSprite({
      texture: textures.frameEdge,
      width: e.length,
      height: BOARD_PADDING,
    });
    edge.anchor.set(0.5);
    edge.position.set(e.x, e.y);
    edge.angle = e.angle;
    floor.addChild(edge);
  }
  // 角: 左上・右上・右下・左下
  const corners = [
    { x: half, y: half, angle: 0 },
    { x: outerW - half, y: half, angle: 90 },
    { x: outerW - half, y: outerH - half, angle: 180 },
    { x: half, y: outerH - half, angle: 270 },
  ];
  for (const c of corners) {
    const corner = new Sprite(textures.frameCorner);
    corner.anchor.set(0.5);
    corner.position.set(c.x, c.y);
    corner.angle = c.angle;
    floor.addChild(corner);
  }
  return floor;
}

/**
 * 使用不可マス（補修工事中）の表示
 * @param upcoming true なら「夜シフトで使えなくなる」予告（点線の枠だけ）
 */
export function createBlockedCell(
  x: number,
  y: number,
  upcoming: boolean,
  textures: BoardTextures,
): Container {
  const left = BOARD_PADDING + x * CELL_SIZE;
  const top = BOARD_PADDING + y * CELL_SIZE;
  if (!upcoming) {
    // 工事中: 工事柵とコーンの素材（assets/board/floor-blocked.svg）
    const sprite = new Sprite(textures.blocked);
    sprite.position.set(left + 2, top + 2);
    sprite.setSize(CELL_SIZE - 4, CELL_SIZE - 4);
    sprite.alpha = 0.92;
    return sprite;
  }
  // 夜シフトの予告: 黄色の点線の枠
  return dashedFrame(left, top, 5).stroke({ width: 3, color: BOARD_THEME.hazardYellow });
}

/**
 * 床タイル（×2床・加算床・×3床）: 色つきの鉄板と、左上の数字（×2・+3。パーツを置いても見える位置）。
 * ボーナス床・今日の出来事の床（期間限定）は、水色の点線の枠で見分けられるようにする。
 * 使用不可は createBlockedCell で描く
 */
export function createFloorTile(
  x: number,
  y: number,
  cell: FloorCell,
  label: string,
  textures: BoardTextures,
): Container {
  const left = BOARD_PADDING + x * CELL_SIZE;
  const top = BOARD_PADDING + y * CELL_SIZE;
  const view = new Container();
  if (cell.tile !== 'blocked') {
    const sprite = new Sprite(textures.floorTiles[cell.tile]);
    sprite.position.set(left, top);
    sprite.setSize(CELL_SIZE, CELL_SIZE);
    view.addChild(sprite);
  }
  const text = new Text({
    text: label,
    style: {
      fill: BOARD_THEME.floorLabel,
      fontSize: 13,
      fontWeight: '900',
      stroke: { color: BOARD_THEME.badgeFill, width: 3 },
    },
  });
  text.position.set(left + 6, top + 4);
  view.addChild(text);
  if (cell.source === 'bonus' || cell.source === 'event') {
    view.addChild(dashedFrame(left, top, 3).stroke({ width: 3, color: BOARD_THEME.floorBonus }));
  }
  return view;
}

/** マスの内側の点線の枠（点線の代わりに短い線分を並べる。色と太さは呼び出し側で stroke する） */
function dashedFrame(left: number, top: number, inset: number): Graphics {
  const g = new Graphics();
  const size = CELL_SIZE - inset * 2;
  for (let i = 0; i < size; i += 10) {
    const len = Math.min(5, size - i);
    g.moveTo(left + inset + i, top + inset).lineTo(left + inset + i + len, top + inset);
    g.moveTo(left + inset + i, top + inset + size).lineTo(
      left + inset + i + len,
      top + inset + size,
    );
    g.moveTo(left + inset, top + inset + i).lineTo(left + inset, top + inset + i + len);
    g.moveTo(left + inset + size, top + inset + i).lineTo(
      left + inset + size,
      top + inset + i + len,
    );
  }
  return g;
}
