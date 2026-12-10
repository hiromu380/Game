import { describe, expect, it } from 'vitest';
import { newlyUnlocked } from '../src/ui/AchievementToasts';

describe('実績解除の知らせ', () => {
  it('前に見ていない ID だけを、解除された順に返す', () => {
    const seen = new Set(['ACH_FIRST_SHIP'] as const);
    expect(newlyUnlocked(seen, ['ACH_FIRST_SHIP', 'ACH_FIRST_SHIFT', 'ACH_FIRST_NIGHT'])).toEqual([
      'ACH_FIRST_SHIFT',
      'ACH_FIRST_NIGHT',
    ]);
    expect(newlyUnlocked(seen, ['ACH_FIRST_SHIP'])).toEqual([]);
  });
});
