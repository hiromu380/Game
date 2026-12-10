/** ラン終了画面の履歴（ui/RunEndScreen.tsx）の棒 */
/**
 * 履歴の棒の長さ（%）。真ん中（50%）がノルマちょうど。
 * ノルマに届かなければ割合どおり、超えた分は桁で伸ばす（100倍で端まで）
 */
export function quotaBarPercent(score: string, quota: number): number {
  if (quota <= 0) return 100;
  const ratio = Number(score) / quota;
  if (!Number.isFinite(ratio)) return 100;
  if (ratio < 1) return Math.max(0, ratio * 50);
  return 50 + 50 * Math.min(1, Math.log10(ratio) / 2);
}
