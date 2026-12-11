/**
 * パーツの説明文
 *
 * 説明文中の数値（倍率など）は i18n に直書きせず、ルールの値を差し込む。
 * こうしておくと balance/ やボス修正で数値が変わっても、説明文が自動で追従する。
 */
import type { PartId, RuleSet } from '@chain-factory/sim';
import type { TranslateFn } from '../i18n';

export function describePart(t: TranslateFn, partId: PartId, rules: RuleSet): string {
  const p = rules.params;
  return t(`part.${partId}.desc`, {
    ...p,
    maxIncomePerSim: rules.maxIncomePerSim,
    // ポンコツロボの倍率は「整数 ÷ 整数」で持っているので、表示用に小数へ直す
    junkbotMin: p.junkbotMinSteps / p.junkbotStepDivisor,
    junkbotMax: p.junkbotMaxSteps / p.junkbotStepDivisor,
    // 「隣のパーツの数×1」の「×1」は読みにくいので、1 倍のときは掛け算を書かない
    pressPerNeighborTimes: times(p.pressPerNeighbor),
    coilPerNeighborTimes: times(p.coilPerNeighbor),
    solarPerEmptyTimes: times(p.solarPerEmpty),
  });
}

/** 「×2」のような掛け算の表記（1 倍なら空にする） */
function times(n: number): string {
  return n === 1 ? '' : `×${n}`;
}
