/**
 * キーボードの割り当て: 既定（config/controls.ts の KEY_BINDINGS）に、プレイヤーが設定で変えた分（上書き）を重ねる
 *
 * - 上書きは操作ごとにキー1つ。そのキーが操作の先頭（ボタンの横のキー表示に出るキー）になる
 * - 上書きで使ったキーは、ほかの操作の既定から外す（W を回転にしたら、W で上へ動かなくなる）
 * - 数字キー（手持ちの番号）・修飾キーなどは割り当てられない（RESERVED_KEYS）
 */
import {
  INVENTORY_SLOT_KEYS,
  KEY_BINDINGS,
  REBINDABLE_ACTIONS,
  type ControlAction,
} from '../config/controls';

/** プレイヤーが変えた割り当て（操作 → キー。KeyboardEvent.key を小文字にしたもの） */
export type KeyOverrides = Partial<Record<ControlAction, string>>;
export type KeyBindings = Record<ControlAction, readonly string[]>;

/** 割り当てられないキー（ほかの用途で使う・押しただけでは文字にならないキー） */
export const RESERVED_KEYS: readonly string[] = [
  ...INVENTORY_SLOT_KEYS,
  'escape',
  'tab',
  'shift',
  'control',
  'alt',
  'meta',
  'capslock',
  'f11',
  'dead',
  'unidentified',
  'process',
];

/** キーの押し方を割り当ての形にする（小文字。割り当てられないキーなら null） */
export function normalizeKey(key: string): string | null {
  const k = key.toLowerCase();
  if (k.length === 0 || RESERVED_KEYS.includes(k)) return null;
  return k;
}

/** 実際に使う割り当て（上書きを重ねたもの） */
export function effectiveBindings(overrides: KeyOverrides): KeyBindings {
  const claimed = new Set(Object.values(overrides).filter((k): k is string => !!k));
  const result = {} as Record<ControlAction, readonly string[]>;
  for (const action of Object.keys(KEY_BINDINGS) as ControlAction[]) {
    const own = overrides[action];
    const defaults = KEY_BINDINGS[action].filter((k) => !claimed.has(k));
    result[action] = own ? [own, ...defaults] : defaults;
  }
  return result;
}

/** 押したキーの操作（上書きを先に見る）。なければ null */
export function actionOfKeyIn(
  bindings: KeyBindings,
  overrides: KeyOverrides,
  key: string,
): ControlAction | null {
  const k = key.toLowerCase();
  for (const action of REBINDABLE_ACTIONS) if (overrides[action] === k) return action;
  for (const [action, keys] of Object.entries(bindings) as [ControlAction, string[]][]) {
    if (keys.includes(k)) return action;
  }
  return null;
}

/** 保存されていた値を検証する（知らない操作・割り当てられないキーは捨てる） */
export function sanitizeOverrides(raw: unknown): KeyOverrides {
  if (typeof raw !== 'object' || raw === null) return {};
  const result: KeyOverrides = {};
  for (const [action, key] of Object.entries(raw as Record<string, unknown>)) {
    if (!REBINDABLE_ACTIONS.includes(action as ControlAction) || typeof key !== 'string') continue;
    const k = normalizeKey(key);
    if (k) result[action as ControlAction] = k;
  }
  return result;
}

// ---- 今の割り当て（入力の処理 input/controls.ts が読む。設定が変わったら Root.tsx が入れ替える） ----

let currentOverrides: KeyOverrides = {};
let current: KeyBindings = effectiveBindings({});

export function setKeyOverrides(overrides: KeyOverrides): void {
  currentOverrides = overrides;
  current = effectiveBindings(overrides);
}

export function getKeyBindings(): KeyBindings {
  return current;
}

/** 押したキーの操作（今の割り当てで） */
export function actionOfKey(key: string): ControlAction | null {
  return actionOfKeyIn(current, currentOverrides, key);
}
