import { describe, expect, it } from 'vitest';
import { HAPPENINGS } from '@ichimon/sim';
import { effectChips } from '../src/effectChips';
import ja from '../src/i18n/ja.json';

const text = ja as Record<string, string>;

describe('出来事の効果の札', () => {
  it('お金・名声・疲れを、符号つきの量で出す', () => {
    const chips = effectChips(
      { effect: { stableMoney: -300_000, prestige: 1, fatigue: 5, boost: 1.15 } },
      0,
    );
    expect(chips.map((c) => [c.key, c.value, c.good])).toEqual([
      ['stable', -300_000, false],
      ['prestige', 1, true],
      ['practice', 15, true],
      ['fatigue', 5, false],
    ]);
  });
  it('関取の人数で変わるご祝儀は、合わせた額で出す', () => {
    const [c] = effectChips({ effect: { stableMoney: 500_000, perSekitoriMoney: 300_000 } }, 2);
    expect(c).toMatchObject({ key: 'stable', value: 1_100_000, good: true });
  });
  it('確率で起きることは「運しだい」にし、何も起きない選択肢は札を出さない', () => {
    expect(
      effectChips({ effect: {}, chance: { p: 0.4, effect: { prestige: -3 } } }, 0),
    ).toMatchObject([{ key: 'prestige', value: -3, good: false, maybe: true }]);
    expect(effectChips({ effect: {} }, 3)).toEqual([]);
  });
  it('選択肢の文には金額を書かない（札と食い違わないように）・同じ文を使い回さない', () => {
    const descs: string[] = [];
    for (const h of HAPPENINGS)
      for (const o of h.options) {
        const k = `happening.${h.id}.${o.key}`;
        expect(text[k], k).not.toMatch(/\d+万円/);
        expect(text[`${k}.desc`], k).not.toMatch(/\d+万円/);
        descs.push(text[`${k}.desc`]!);
      }
    expect(new Set(descs).size).toBe(descs.length);
  });
});
