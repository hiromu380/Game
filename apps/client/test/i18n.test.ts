import { DEFAULT_RULES, PART_IDS } from '@chain-factory/sim';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json';
import ja from '../src/i18n/ja.json';
import { translate } from '../src/i18n';
import { describePart } from '../src/ui/partText';

describe('i18n ファイル', () => {
  it('ja と en のキーが一致している', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ja).sort());
  });

  it('翻訳ごとのプレースホルダーが一致している', () => {
    for (const key of Object.keys(ja) as (keyof typeof ja)[]) {
      const placeholders = (message: string) =>
        [...message.matchAll(/\{(\w+)\}/g)].map(([, name]) => name).sort();
      expect(placeholders(en[key])).toEqual(placeholders(ja[key]));
    }
  });

  it('全パーツの名前と説明がある', () => {
    for (const id of PART_IDS) {
      expect(ja).toHaveProperty([`part.${id}.name`]);
      expect(ja).toHaveProperty([`part.${id}.desc`]);
    }
  });

  it('パーツの説明文はすべての数値が埋まり、「×1」を書かない', () => {
    for (const lang of ['ja', 'en'] as const) {
      const t = (key: string, params?: Record<string, string | number>) =>
        translate(lang, key, params);
      for (const id of PART_IDS) {
        const text = describePart(t as never, id, DEFAULT_RULES);
        expect(text).not.toMatch(/\{\w+\}/);
        expect(text).not.toMatch(/[×x]1(?![\d.])/);
      }
    }
  });
});
