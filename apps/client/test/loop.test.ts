import { describe, expect, it } from 'vitest';
import { arpeggio, bar, loopNotes, stepSeconds, type LoopRecipe } from '../src/audio/loop';
import { BGM_ASSETS } from '../src/audio/manifest';

const recipe: LoopRecipe = {
  bpm: 120,
  root: 110,
  volume: 1,
  tracks: [
    { wave: 'sine', volume: 0.1, steps: [0, null, 12, null], length: 1 },
    { wave: 'noise', volume: 0.1, steps: [null, 0], length: 0.5 },
  ],
};

describe('合成の BGM の楽譜', () => {
  it('1ステップは16分音符', () => {
    expect(stepSeconds(recipe)).toBeCloseTo(0.125);
  });
  it('トラックごとの長さでくり返し、時刻と高さを求める', () => {
    const notes = loopNotes(recipe, 0, 6);
    expect(notes.map((n) => [n.track, n.step])).toEqual([
      [0, 0],
      [1, 1],
      [0, 2],
      [1, 3],
      [0, 4],
      [1, 5],
    ]);
    expect(notes[2]!.freq).toBeCloseTo(220);
    expect(notes[4]!.at).toBeCloseTo(0.5);
    expect(notes[1]!.duration).toBeCloseTo(0.0625);
  });
  it('区間を分けて求めても、まとめて求めたのと同じ（予約を分けても音が重複・欠落しない）', () => {
    const whole = loopNotes(recipe, 0, 40);
    const split = [...loopNotes(recipe, 0, 13), ...loopNotes(recipe, 13, 40)];
    expect(split).toEqual(whole);
  });
  it('楽譜の道具', () => {
    expect(bar('x..x', 5)).toEqual([5, null, null, 5]);
    expect(arpeggio([1, 2, 3], [0, 2])).toEqual([1, null, 3, null]);
  });
  it('仮の BGM はどのトラックも小節（16ステップ）の倍数の長さ', () => {
    for (const asset of Object.values(BGM_ASSETS)) {
      if (asset?.kind !== 'loop') continue;
      for (const track of asset.recipe.tracks) expect(track.steps.length % 16).toBe(0);
    }
  });
});
