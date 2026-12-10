import { describe, expect, it } from 'vitest';
import { scoreAbs, scoreFromString, scoreOf, scoreSub, scoreToString } from '../src';

describe('スコアの差', () => {
  it('引き算は負にもなり、絶対値で大きさを取れる', () => {
    expect(scoreToString(scoreSub(scoreOf(5), scoreOf(8)))).toBe('-3');
    expect(scoreToString(scoreAbs(scoreSub(scoreOf(5), scoreOf(8))))).toBe('3');
    expect(scoreToString(scoreSub(scoreOf(8), scoreOf(5)))).toBe('3');
  });

  it('桁の大きい値でも正確', () => {
    const big = scoreFromString('123456789012345678901234567890');
    expect(scoreToString(scoreSub(big, scoreOf(1)))).toBe('123456789012345678901234567889');
  });
});
