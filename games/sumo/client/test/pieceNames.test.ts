import { describe, expect, it } from 'vitest';
import ja from '../src/i18n/ja.json';
import en from '../src/i18n/en.json';
import { pieceKey } from '../src/art/hakoniwa/grid';
import { CLASSIC } from '../src/art/sprites/keikoba';

/** 箱庭で押せる物（行き先のある物）の絵。名前の札に出るので、どれも日本語と英語の名前がいる */
const LINKED = [
  'omoya',
  'dorm_1',
  'dorm_2',
  'dorm_3',
  'chanko',
  'gate',
  'clinic',
  'nafuda',
  'nobori',
  'dohyo',
  'teppo',
  'keikoba_modern',
  CLASSIC.plain,
  CLASSIC.gym,
];

describe('箱庭の押せる物の名前', () => {
  it('どの絵にも名前がある（鍵がそのまま出ない）', () => {
    for (const s of LINKED) {
      expect(ja, s).toHaveProperty([pieceKey(s)]);
      expect(en, s).toHaveProperty([pieceKey(s)]);
    }
  });
});
