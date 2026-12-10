import { scoreFromString, scoreOf, scoreToString } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import { quotaMultiple } from '../src/playback/quotaMultiple';
import { EFFECTS_CONFIG } from '../src/config/effects';

describe('ノルマの何倍か', () => {
  it('切り捨てで求める', () => {
    expect(scoreToString(quotaMultiple(scoreOf(23328), 80)!)).toBe('291');
  });
  it('下限に届かなければ出さない', () => {
    const min = EFFECTS_CONFIG.quotaMultipleMin;
    expect(quotaMultiple(scoreOf(min * 10 - 1), 10)).toBeNull();
    expect(scoreToString(quotaMultiple(scoreOf(min * 10), 10)!)).toBe(String(min));
  });
  it('ノルマが 0 以下なら出さない', () => {
    expect(quotaMultiple(scoreOf(100), 0)).toBeNull();
  });
  it('巨大な出荷量でも正確に割る', () => {
    const big = scoreFromString('123456789012345678901234567890');
    expect(scoreToString(quotaMultiple(big, 10)!)).toBe('12345678901234567890123456789');
  });
});
