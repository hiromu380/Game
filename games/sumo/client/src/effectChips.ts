/**
 * 出来事の選択肢の効果を、札（「名声 +1」「口座 −30万円」）にする純粋関数。
 * 札は sim の効果のデータからだけ作る（説明の文と効果が食い違わないように、文には数を書かない）
 */
import type { HappeningEffect, HappeningOption } from '@ichimon/sim';

export type ChipKey =
  | 'stable'
  | 'personal'
  | 'prestige'
  | 'fatigue'
  | 'practice'
  | 'injury'
  | 'heal'
  | 'ability'
  | 'weight'
  | 'retire'
  | 'candidate';

export interface EffectChip {
  key: ChipKey;
  /** 量（起きるかどうかだけのものは null） */
  value: number | null;
  /** 親方にとってよいこと・痛いこと */
  good: boolean;
  /** 運しだいで起きる（chance の効果） */
  maybe: boolean;
}

function chipsOf(e: HappeningEffect, sekitori: number, maybe: boolean): EffectChip[] {
  const out: EffectChip[] = [];
  const add = (key: ChipKey, value: number | null | undefined, good: boolean) => {
    if (value === undefined || value === 0) return;
    out.push({ key, value, good, maybe });
  };
  const stable = (e.stableMoney ?? 0) + (e.perSekitoriMoney ?? 0) * sekitori;
  add('stable', stable, stable > 0);
  add('personal', e.personalMoney, (e.personalMoney ?? 0) > 0);
  add('prestige', e.prestige, (e.prestige ?? 0) > 0);
  // 次の稽古の伸びは、倍率を ±% で
  const practice = Math.round(((e.boost ?? 1) - 1) * 100);
  add('practice', practice, practice > 0);
  if (e.ability) add('ability', null, true);
  add('weight', e.weightKg, true);
  if (e.heal) add('heal', e.heal, true);
  if (e.candidate) add('candidate', null, true);
  add('fatigue', e.fatigue, (e.fatigue ?? 0) < 0);
  if (e.injuryRisk) add('injury', Math.round(e.injuryRisk * 100), false);
  if (e.retireRequest) add('retire', null, false);
  return out;
}

/** 選択肢の札（決まって起きること → 運しだいのこと）。sekitori は部屋の関取の数 */
export function effectChips(
  o: Pick<HappeningOption, 'effect' | 'chance'>,
  sekitori: number,
): EffectChip[] {
  return [
    ...chipsOf(o.effect, sekitori, false),
    ...(o.chance ? chipsOf(o.chance.effect, sekitori, true) : []),
  ];
}
