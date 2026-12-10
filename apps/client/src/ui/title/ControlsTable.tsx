/**
 * 遊び方の「操作」のページ: 操作ごとに、マウス・キーボード・コントローラーでの押し方を表にする。
 * キー・ボタンの名前は割り当て（config/controls.ts）から引く（割り当てを変えても表がずれない）
 */
import type { ControlAction } from '../../config/controls';
import { useI18n } from '../../i18n';
import { keyCapLabel } from '../KeyCap';
import { useKeyBindings } from '../../settings/useKeyBindings';

/** キー・ボタン: 割り当てから引く操作か、割り当ての表にない固定の表記 */
type Key = { action: ControlAction } | { text: string };

type RowId =
  | 'cursor'
  | 'place'
  | 'rotate'
  | 'move'
  | 'sell'
  | 'pick'
  | 'reroll'
  | 'trial'
  | 'commit'
  | 'skip'
  | 'pause'
  | 'undo'
  | 'redo'
  | 'cancel';
type MouseId =
  | 'point'
  | 'click'
  | 'rightClick'
  | 'drag'
  | 'dragToSell'
  | 'dragFromList'
  | 'button'
  | 'settingsButton';

interface Row {
  /** 操作の名前（i18n の howTo.controls.row.*） */
  id: RowId;
  /** マウスでの操作（i18n の howTo.controls.mouse.*。null は「—」） */
  mouse: MouseId | null;
  keys: Key[];
  pad: Key[];
}

const ROWS: Row[] = [
  { id: 'cursor', mouse: 'point', keys: [{ text: '↑↓←→' }], pad: [{ text: '✚' }] },
  { id: 'place', mouse: 'click', keys: [{ action: 'confirm' }], pad: [{ action: 'confirm' }] },
  { id: 'rotate', mouse: 'rightClick', keys: [{ action: 'rotate' }], pad: [{ action: 'rotate' }] },
  { id: 'move', mouse: 'drag', keys: [{ action: 'pickUp' }], pad: [{ action: 'pickUp' }] },
  { id: 'sell', mouse: 'dragToSell', keys: [{ text: 'Del' }], pad: [] },
  {
    id: 'pick',
    mouse: 'dragFromList',
    keys: [{ text: '1〜9' }, { action: 'shop' }, { action: 'inventory' }],
    pad: [{ action: 'shop' }, { action: 'inventory' }],
  },
  { id: 'reroll', mouse: 'button', keys: [{ action: 'reroll' }], pad: [{ action: 'reroll' }] },
  { id: 'trial', mouse: 'button', keys: [{ action: 'trial' }], pad: [{ action: 'trial' }] },
  { id: 'commit', mouse: 'button', keys: [{ action: 'commit' }], pad: [{ action: 'commit' }] },
  { id: 'skip', mouse: null, keys: [{ action: 'confirm' }], pad: [{ action: 'confirm' }] },
  {
    id: 'pause',
    mouse: 'settingsButton',
    keys: [{ text: 'Esc' }, { action: 'commit' }],
    pad: [{ action: 'commit' }],
  },
  { id: 'undo', mouse: 'button', keys: [{ text: 'Ctrl+Z' }], pad: [{ action: 'undo' }] },
  { id: 'redo', mouse: null, keys: [{ text: 'Ctrl+Y' }], pad: [] },
  {
    id: 'cancel',
    mouse: null,
    keys: [{ action: 'cancel' }],
    pad: [{ action: 'cancel' }, { action: 'menu' }],
  },
];

function KeyList({ keys, mode }: { keys: Key[]; mode: 'keys' | 'gamepad' }) {
  const bindings = useKeyBindings();
  const labels = keys
    .map((k) => ('text' in k ? k.text : keyCapLabel(k.action, mode, bindings)))
    .filter((label): label is string => label !== null);
  if (labels.length === 0) return <>—</>;
  return (
    <>
      {labels.map((label) => (
        <kbd key={label} className={`controls-table__key ${mode === 'gamepad' ? 'is-pad' : ''}`}>
          {label}
        </kbd>
      ))}
    </>
  );
}

export function ControlsTable() {
  const { t } = useI18n();
  return (
    <table className="controls-table">
      <thead>
        <tr>
          <th />
          <th>{t('howTo.controls.col.mouse')}</th>
          <th>{t('howTo.controls.col.keys')}</th>
          <th>{t('howTo.controls.col.pad')}</th>
        </tr>
      </thead>
      <tbody>
        {ROWS.map((row) => (
          <tr key={row.id}>
            <th scope="row">{t(`howTo.controls.row.${row.id}`)}</th>
            <td>{row.mouse ? t(`howTo.controls.mouse.${row.mouse}`) : '—'}</td>
            <td>
              <KeyList keys={row.keys} mode="keys" />
            </td>
            <td>
              <KeyList keys={row.pad} mode="gamepad" />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
