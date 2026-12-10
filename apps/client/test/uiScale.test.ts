import { describe, expect, it } from 'vitest';
import { uiScaleFor } from '../src/boot/uiScale';

describe('uiScaleFor', () => {
  it('基準（1920×1080）以下では拡大しない', () => {
    expect(uiScaleFor(1920, 1080)).toBe(1);
    expect(uiScaleFor(1366, 768)).toBe(1);
    expect(uiScaleFor(2560, 1080)).toBe(1); // 高さが基準どおりなら横だけ広くても拡大しない
  });

  it('幅と高さの小さいほうに合わせ、0.05 刻みに切り捨てる', () => {
    expect(uiScaleFor(2560, 1440)).toBe(1.3);
    expect(uiScaleFor(2560, 1600)).toBe(1.3);
    expect(uiScaleFor(3440, 1440)).toBe(1.3);
  });

  it('上限（2 倍）を超えない', () => {
    expect(uiScaleFor(3840, 2160)).toBe(2);
    expect(uiScaleFor(5120, 2880)).toBe(2);
  });
});
