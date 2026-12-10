/**
 * キーボード・コントローラーで操作しているときに、試運転・本番の下に出す操作の一覧
 *
 * キーの表記は今の割り当て（設定のキー割り当て）から作る。文言は i18n の controls.keysHint.*
 */
import type { ControlAction } from '../config/controls';
import type { KeyBindings } from '../input/keyBindings';
import { keyCapLabel } from './KeyCap';

export type KeysHintId =
  | 'move'
  | 'place'
  | 'rotate'
  | 'pickUp'
  | 'sell'
  | 'deselect'
  | 'panels'
  | 'reroll'
  | 'trial'
  | 'commit'
  | 'undo'
  | 'menu';

export interface KeysHintItem {
  id: KeysHintId;
  /** キー・ボタンの表記（例: 「↑↓←→」「Q / E」） */
  keys: string;
}

// 並びは大事な順（1行に入りきらない分は後ろから隠れる）
const ITEMS: { id: KeysHintId; actions: ControlAction[]; join: string }[] = [
  { id: 'move', actions: ['up', 'down', 'left', 'right'], join: '' },
  { id: 'place', actions: ['confirm'], join: '' },
  { id: 'rotate', actions: ['rotate'], join: '' },
  { id: 'trial', actions: ['trial'], join: '' },
  { id: 'commit', actions: ['commit'], join: '' },
  { id: 'pickUp', actions: ['pickUp'], join: '' },
  { id: 'sell', actions: [], join: '' },
  { id: 'undo', actions: ['undo'], join: '' },
  { id: 'panels', actions: ['shop', 'inventory'], join: ' / ' },
  { id: 'reroll', actions: ['reroll'], join: '' },
  { id: 'deselect', actions: ['cancel'], join: '' },
  { id: 'menu', actions: ['menu'], join: '' },
];

export function keysHintItems(mode: 'keys' | 'gamepad', bindings: KeyBindings): KeysHintItem[] {
  return ITEMS.flatMap(({ id, actions, join }): KeysHintItem[] => {
    // 元に戻すはキーボードでは Ctrl+Z 固定（割り当ての表にない）
    if (id === 'undo' && mode === 'keys') return [{ id, keys: 'Ctrl+Z' }];
    // 売るはキーボードだけ（Delete 固定。コントローラーは選択の欄の「売却」ボタン）
    if (id === 'sell') return mode === 'keys' ? [{ id, keys: 'Del' }] : [];
    // コントローラーの方向は十字キー（ボタンの名前の表にない。操作説明の表と同じ記号）
    if (id === 'move' && mode === 'gamepad') return [{ id, keys: '✚' }];
    const labels = actions.map((a) => keyCapLabel(a, mode, bindings));
    if (labels.some((l) => l === null)) return [];
    return [{ id, keys: labels.join(join) }];
  });
}
