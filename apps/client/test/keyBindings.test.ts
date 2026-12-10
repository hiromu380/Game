import { describe, expect, it } from 'vitest';
import { KEY_BINDINGS } from '../src/config/controls';
import {
  actionOfKey,
  actionOfKeyIn,
  effectiveBindings,
  normalizeKey,
  setKeyOverrides,
} from '../src/input/keyBindings';
import { keyCapLabel } from '../src/ui/KeyCap';
import { keysHintItems } from '../src/ui/keysHint';

describe('キー割り当ての上書き', () => {
  it('上書きがなければ既定のまま', () => {
    expect(effectiveBindings({})).toEqual(KEY_BINDINGS);
  });

  it('上書きしたキーが先頭になり、そのキーはほかの操作の既定から外れる', () => {
    const bindings = effectiveBindings({ rotate: 'w' });
    expect(bindings.rotate).toEqual(['w', 'r']);
    expect(bindings.up).toEqual(['arrowup']);
    expect(actionOfKeyIn(bindings, { rotate: 'w' }, 'W')).toBe('rotate');
    expect(actionOfKeyIn(bindings, { rotate: 'w' }, 'ArrowUp')).toBe('up');
  });

  it('数字・Esc・修飾キーは割り当てられない', () => {
    expect(normalizeKey('1')).toBeNull();
    expect(normalizeKey('Escape')).toBeNull();
    expect(normalizeKey('Shift')).toBeNull();
    expect(normalizeKey('G')).toBe('g');
  });

  it('今の割り当てを入れ替えると、入力とキー表示が新しい割り当てになる', () => {
    setKeyOverrides({ trial: 'k' });
    expect(actionOfKey('k')).toBe('trial');
    expect(keyCapLabel('trial', 'keys')).toBe('K');
    setKeyOverrides({});
    expect(actionOfKey('k')).toBeNull();
    expect(actionOfKey('g')).toBe('reroll');
    expect(keyCapLabel('trial', 'keys')).toBe('T');
  });
});

describe('操作の一覧（試運転・本番の下）', () => {
  it('キーボードは今の割り当てで書く（元に戻すは Ctrl+Z）', () => {
    const items = keysHintItems('keys', effectiveBindings({ trial: 'g' }));
    const byId = Object.fromEntries(items.map((i) => [i.id, i.keys]));
    expect(byId.move).toBe('↑↓←→');
    expect(byId.trial).toBe('G');
    expect(byId.panels).toBe('Q / E');
    expect(byId.undo).toBe('Ctrl+Z');
    expect(byId.sell).toBe('Del');
  });

  it('コントローラーはボタンの名前で書く', () => {
    const byId = Object.fromEntries(
      keysHintItems('gamepad', effectiveBindings({})).map((i) => [i.id, i.keys]),
    );
    expect(byId.move).toBe('✚');
    expect(byId.place).toBe('A');
    expect(byId.panels).toBe('LB / RB');
    expect(byId.undo).toBe('RT');
    expect(byId.sell).toBeUndefined();
  });

  it('再生中はスキップと一時停止だけ、再生の終わりは出さない', () => {
    const bindings = effectiveBindings({});
    expect(keysHintItems('keys', bindings, 'playing').map((i) => [i.id, i.keys])).toEqual([
      ['skip', 'Enter'],
      ['pause', 'P'],
    ]);
    expect(keysHintItems('keys', bindings, 'finished')).toEqual([]);
  });
});
