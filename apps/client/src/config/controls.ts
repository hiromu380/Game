/**
 * キーボード・コントローラーの割り当て（操作の設定はこのファイルに集約する: CLAUDE.md「Steam 連携」）
 *
 * - キーは KeyboardEvent.key（小文字にして比べる）
 * - コントローラーは Gamepad API の標準配置（standard mapping）のボタン番号。
 *   Steam Deck・Xbox 系: 0=A 1=B 2=X 3=Y 4=LB 5=RB 8=Back 9=Start 10=左スティック押し込み
 *   11=右スティック押し込み 12〜15=十字キー（上下左右）
 *   Steam Input が Deck の操作をこの配置で渡す（要確認: 実機）
 */

/** ゲームの操作（入力の種類によらない） */
export type ControlAction =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  /** 決定: 盤面では「置く・選ぶ」、メニューでは「押す」 */
  | 'confirm'
  /** 取り消し: 盤面では選択解除、メニューでは閉じる・戻る */
  | 'cancel'
  | 'rotate'
  /** カーソルのマスのパーツを手持ちに戻し、そのまま「置く」状態にする（移動に使う） */
  | 'pickUp'
  | 'trial'
  | 'commit'
  /** ショップの一覧へ（L） */
  | 'shop'
  /** 手持ちの一覧へ（R） */
  | 'inventory'
  /** メニューへ（ヘッダーのボタン: 諦める・デイリー・設定。コントローラーの Back） */
  | 'menu'
  /** 盤面の操作を元に戻す（キーボードは Ctrl+Z で別に受ける: App.tsx） */
  | 'undo'
  /** ショップの品ぞろえを引き直す（有料） */
  | 'reroll';

export const KEY_BINDINGS: Record<ControlAction, readonly string[]> = {
  up: ['arrowup', 'w'],
  down: ['arrowdown', 's'],
  left: ['arrowleft', 'a'],
  right: ['arrowright', 'd'],
  confirm: ['enter', ' '],
  cancel: ['escape', 'backspace'],
  rotate: ['r'],
  pickUp: ['f'],
  trial: ['t'],
  commit: ['p'],
  shop: ['q'],
  inventory: ['e'],
  menu: ['m'],
  undo: [],
  reroll: ['g'],
};

/** 設定でキーを変えられる操作（キー割り当ての画面に並べる順。元に戻すは Ctrl+Z で固定） */
export const REBINDABLE_ACTIONS: readonly ControlAction[] = [
  'up',
  'down',
  'left',
  'right',
  'confirm',
  'cancel',
  'rotate',
  'pickUp',
  'trial',
  'commit',
  'shop',
  'inventory',
  'reroll',
  'menu',
];

/** 手持ちの n 番目のパーツを選ぶキー（左から 1〜9。キーボードだけ） */
export const INVENTORY_SLOT_KEYS: readonly string[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export const GAMEPAD_BUTTONS: Record<ControlAction, readonly number[]> = {
  up: [12],
  down: [13],
  left: [14],
  right: [15],
  confirm: [0],
  cancel: [1],
  rotate: [2],
  pickUp: [6],
  trial: [3],
  commit: [9],
  shop: [4],
  inventory: [5],
  menu: [8],
  undo: [7],
  reroll: [11],
};

/** コントローラーのボタンの表示名（ボタンの横に出すキー表示: ui/KeyCap.tsx） */
export const GAMEPAD_BUTTON_LABELS: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'Back',
  9: 'Start',
  10: 'LS',
  11: 'RS',
};

/** キーの表示名（1文字のキーは大文字にして出す） */
export const KEY_LABELS: Record<string, string> = {
  ' ': 'Space',
  enter: 'Enter',
  escape: 'Esc',
  backspace: 'BS',
  arrowup: '↑',
  arrowdown: '↓',
  arrowleft: '←',
  arrowright: '→',
};

export const GAMEPAD_CONFIG = {
  /** スティックをこの割合以上倒したら方向の入力にする */
  stickThreshold: 0.5,
  /** 方向の押しっぱなし: 最初のくり返しまで・以後の間隔（ミリ秒） */
  repeatDelayMs: 350,
  repeatIntervalMs: 110,
} as const;

/** 押しっぱなしでくり返す操作（方向だけ） */
export const REPEATABLE: readonly ControlAction[] = ['up', 'down', 'left', 'right'];
