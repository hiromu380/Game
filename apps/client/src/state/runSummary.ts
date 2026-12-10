/**
 * ラン終了時の要約（結果画面・共有カードで使う）
 */
import type { RunState } from '@chain-factory/sim';

/**
 * 何シフト目まで到達したか（1から数える）。
 * 終わったときのシフト（クリア・ノルマ未達・諦めた）を含める。
 * history は本番を確定したシフトだけなので、諦めたランでは数が1つ少なくなる（使わない）
 */
export function reachedShift(run: RunState): number {
  return run.shiftIndex + 1;
}
