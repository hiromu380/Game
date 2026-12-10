import { describe, expect, it } from 'vitest';
import { keyCapLabel } from '../src/ui/KeyCap';

describe('キー表示', () => {
  it('キーボードは1文字を大文字に、特殊キーは表示名にする', () => {
    expect(keyCapLabel('trial', 'keys')).toBe('T');
    expect(keyCapLabel('commit', 'pointer')).toBe('P');
    expect(keyCapLabel('cancel', 'keys')).toBe('Esc');
    expect(keyCapLabel('up', 'keys')).toBe('↑');
  });

  it('コントローラーはボタン名にする', () => {
    expect(keyCapLabel('confirm', 'gamepad')).toBe('A');
    expect(keyCapLabel('commit', 'gamepad')).toBe('Start');
    expect(keyCapLabel('shop', 'gamepad')).toBe('LB');
  });
});
