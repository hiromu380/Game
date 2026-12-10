/**
 * パーツの系統（素材の色の選び方: docs/art-style.md「パーツの系統色」）
 * 素材の生成（art/parts.ts）と、盤面の発光色（manifest.ts）の両方で使う
 */
import type { PartId } from '@chain-factory/sim';
import type { Family } from './palette';

export const PART_FAMILY: Record<PartId, Family> = {
  switch: 'hazard',
  conveyor: 'basic',
  dock: 'basic',
  junkbot: 'basic',
  gear: 'multiplier',
  press: 'multiplier',
  merger: 'multiplier',
  chainMeter: 'multiplier',
  splitter: 'branch',
  spreader: 'branch',
  barrel: 'branch',
  copier: 'branch',
  reflector: 'retrigger',
  turntable: 'retrigger',
  rebooter: 'retrigger',
  oiler: 'retrigger',
  coil: 'placement',
  solar: 'placement',
  inspector: 'placement',
  piggyBank: 'economy',
  coinSorter: 'economy',
  relay: 'placement',
  battery: 'multiplier',
  sorter: 'branch',
};

/** 一覧での系統の並び（シナジーの軸ごと: CLAUDE.md「パーツ一覧」。スイッチの hazard は含めない） */
export const FAMILY_ORDER: Exclude<Family, 'hazard'>[] = [
  'multiplier',
  'branch',
  'retrigger',
  'placement',
  'economy',
  'basic',
];
