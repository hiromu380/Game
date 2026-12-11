/**
 * カラーパレット（色の定義はこのファイル1か所に集約する: CLAUDE.md「実装ルール」・docs/art-style.md）
 *
 * - 画面（CSS）: `pnpm --filter @chain-factory/client art` で src/styles/palette.css の CSS 変数に書き出す
 * - 盤面（PixiJS）: manifest.ts の BOARD_THEME がここを参照する
 * - 素材（SVG）: art/ の生成スクリプトがここの色を埋め込んで src/assets/ に書き出す
 * 色を変えたら `pnpm --filter @chain-factory/client art` で書き出し直す（ずれはテストで検出する）。
 */

/** 画面の基本色（CSS 変数 --<キー> として書き出す） */
export const UI_COLORS = {
  bg: '#1a1c20',
  panel: '#262a31',
  'panel-border': '#3a3f48',
  text: '#eef0f3',
  muted: '#a3aab5',
  /** ハザードイエロー（アクセント・警告・ハザード柄） */
  accent: '#ffc107',
  'hazard-black': '#2b2b2b',
  /** 本番スイッチの赤 */
  primary: '#e53935',
  'primary-hover': '#f44336',
  'primary-shadow': '#8e1414',
  secondary: '#3a404a',
  /** ノルマ達成・良い結果 */
  met: '#69f0ae',
  /** ノルマ未達・悪い結果 */
  missed: '#ff5252',
  selected: '#ffeb3b',
  /** 光の当たった金属の板（PC 版のパネル）と、棚に並ぶ品物の台（docs/art-style.md「環境の光」） */
  plate: '#2a2e36',
  shelf: '#343943',
  'shelf-hover': '#3d434e',
} as const;

/** 素材の線（アウトライン）と、共通の白・黒 */
export const INK = {
  /** 素材の輪郭線（ほぼ黒の紺。純黒より柔らかく見える） */
  outline: '#1b1f27',
  white: '#ffffff',
  black: '#000000',
  /** 金属パーツの地の色 */
  steel: '#90a4ae',
  steelLight: '#cfd8dc',
  steelDark: '#546e7a',
} as const;

/**
 * パーツの系統色（docs/art-style.md「パーツ」）
 * 倍率=橙、分岐=紫、再発動=水色、配置=緑、経済=桃、基本=灰と黄
 */
export const FAMILY_COLORS = {
  multiplier: { main: '#fb8c00', light: '#ffcc80' },
  branch: { main: '#8e24aa', light: '#ce93d8' },
  retrigger: { main: '#00acc1', light: '#80deea' },
  placement: { main: '#43a047', light: '#a5d6a7' },
  economy: { main: '#ec407a', light: '#f8bbd0' },
  basic: { main: '#90a4ae', light: '#eceff1' },
  hazard: { main: '#ffc107', light: '#ffe082' },
} as const;

export type Family = keyof typeof FAMILY_COLORS;

/** 素材の質感ごとの色（段ボール・銅線・硬貨など、系統色以外の細部に使う） */
export const MATERIAL_COLORS = {
  cardboard: '#c8a165',
  cardboardDark: '#8d6e3f',
  copper: '#d9822b',
  copperLight: '#ffb74d',
  coin: '#ffd54f',
  glass: '#b3e5fc',
  oil: '#4e342e',
  paper: '#fafafa',
  solarCell: '#1e3a5f',
  solarCellLight: '#3f6fa3',
  sun: '#ffca28',
  fire: '#ff7043',
  shadowHole: '#1b1f27',
} as const;

/** マスコット「ボルト」 */
export const BOLT_COLORS = {
  body: '#7cb342',
  bodyLight: '#9ccc65',
  outline: '#33691e',
  lamp: '#ffeb3b',
  eye: '#ffffff',
  pupil: '#212121',
  cheek: '#f48fb1',
  sweat: '#81d4fa',
} as const;

/** ボルトのロケット（1ランの目的。組み上がっていく様子を段階ごとの絵で見せる） */
export const ROCKET_COLORS = {
  body: '#eceff1',
  bodyShade: '#b0bec5',
  accent: '#e53935',
  accentShade: '#b71c1c',
  window: '#b3e5fc',
  lamp: '#ffeb3b',
  /** まだ組み上がっていない部分の点線 */
  ghost: '#6b7380',
  flame: '#ff7043',
  flameCore: '#ffca28',
} as const;

/** タイトル画面の背景（夕暮れの空・工場のシルエット・煙・歯車。CSS 変数 --title-<キー> にも書き出す） */
export const TITLE_COLORS = {
  'sky-top': '#141b33',
  'sky-bottom': '#3d2a55',
  glow: '#ff8a50',
  factory: '#101218',
  'factory-edge': '#262b38',
  window: '#ffd54f',
  smoke: '#8f97aa',
  gear: '#2a3350',
} as const;

/** 盤面（床・枠・マス）とボス */
export const BOARD_COLORS = {
  background: '#23272e',
  floorA: '#4a4f57',
  floorB: '#454a52',
  floorLine: '#363a41',
  /** 床の汚れ・ボルトの頭など、床の細部 */
  floorDetail: '#3d4249',
  hazardYellow: '#ffc107',
  hazardBlack: '#2b2b2b',
  /** PC 版のページの背景（工場の壁。art/board.ts の factoryWall） */
  wall: '#1d2026',
  wallSeamDark: '#121418',
  wallSeamLight: '#2a2e36',
  /** 使用不可マス（補修工事） */
  blocked: '#c62828',
  /** 床タイル: ×2床・加算床・×3床（盤面の下層。パーツより控えめに、地の床に重ねる） */
  floorDouble: '#ffb300',
  floorAdd: '#43a047',
  floorTriple: '#e91e63',
  /** 床タイルの数字（×2・+3・×3） */
  floorLabel: '#fff8e1',
  /** ボーナス床・今日の出来事の床（期間限定）の枠 */
  floorBonus: '#4dd0e1',
  selected: '#ffeb3b',
  ghostOk: '#69f0ae',
  arrowFill: '#ffeb3b',
  arrowStroke: '#3e2723',
  badgeFill: '#212121',
  /** パーツの厚み（同じ絵を暗く塗って右下にずらす。config/effects.ts の lighting.partDepth） */
  partDepth: '#0b0d12',
  badgeText: '#ffeb3b',
  signalText: '#1b1f27',
  glow: '#ffffff',
  reset: '#4dd0e1',
  shipText: '#69f0ae',
  pipFilled: '#ffeb3b',
  pipEmpty: '#9e9e9e',
  incomeText: '#ffd54f',
  tooltipBg: '#111418',
  tooltipText: '#ffffff',
} as const;

/** 信号の色（値の桁数が増えるほど派手になる） */
export const SIGNAL_TIERS = [
  '#fff176',
  '#ffb74d',
  '#ff7043',
  '#f06292',
  '#ba68c8',
  '#4dd0e1',
] as const;

/** 信号が消えた理由ごとの色（状態表示） */
export const VANISH_COLORS = {
  outOfBoard: '#90a4ae',
  emptyCell: '#ffb74d',
  exhausted: '#ef5350',
  blocked: '#c62828',
  inert: '#9575cd',
  /** 消えたのではなく、蓄電池に溜まったまま終わった（2本目が来なかった） */
  charged: '#29b6f6',
} as const;

/** 連鎖演出の光（ピーク・ノルマ超え・桁上がりだけ。範囲と明るさの上限は docs/art-style.md） */
export const FX_COLORS = {
  flash: '#fff3c4',
  /** 盤面を上から照らす作業灯の色（不透明度は config/effects.ts の lighting） */
  workLamp: '#ffc478',
  /** 出荷の箱（出荷口から出荷量へ飛ぶ。段ボールの色とテープの色） */
  shipBox: '#c49a6c',
  shipBoxTape: '#8d6e4a',
  /** 給料の硬貨（給料明細から予算へ飛ぶ。面の色と縁の色） */
  coin: '#ffcc3d',
  coinEdge: '#b07a12',
  /** 再生後に盤面へ残す「信号が通った道すじ」 */
  trace: '#e3f2fd',
} as const;

/** '#rrggbb' → 0xRRGGBB（PixiJS 用） */
export function hex(color: string): number {
  return parseInt(color.slice(1), 16);
}

/** 色を暗くする（1段の影に使う。amount 0〜1） */
export function darken(color: string, amount: number): string {
  const n = hex(color);
  const channel = (shift: number) => Math.round(((n >> shift) & 0xff) * (1 - amount));
  return `#${[16, 8, 0].map((s) => channel(s).toString(16).padStart(2, '0')).join('')}`;
}
