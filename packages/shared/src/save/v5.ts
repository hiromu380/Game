/**
 * セーブデータ v5（新しく解放したパーツの印）
 * - newParts: 解放したが、まだ一度も買っていないパーツ（ショップに「NEW」の印を付ける）
 * - v4 からの変換では空にする（すでに解放済みのパーツに印を付け直さない）
 */
import type { AchievementProgress, MetaProgress, PartId, RunState } from '@chain-factory/sim';

export interface SaveDataV5 {
  version: 5;
  /** 進行中のラン（なければ null） */
  run: RunState | null;
  meta: MetaProgress;
  achievements: AchievementProgress;
  /** 解放したが、まだ一度も買っていないパーツ */
  newParts: PartId[];
}
