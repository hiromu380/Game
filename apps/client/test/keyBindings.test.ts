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
    setKeyOverrides({ trial: 'g' });
    expect(actionOfKey('g')).toBe('trial');
    expect(keyCapLabel('trial', 'keys')).toBe('G');
    setKeyOverrides({});
    expect(actionOfKey('g')).toBeNull();
    expect(keyCapLabel('trial', 'keys')).toBe('T');
  });
});
