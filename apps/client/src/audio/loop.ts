/**
 * 合成で鳴らす BGM（ループ）の楽譜と、楽譜から「いつ・どの高さで鳴らすか」を求める純粋関数
 *
 * - 1ステップ = 16分音符。トラックごとに長さ（steps の数）が違ってよく、それぞれの長さでくり返す
 * - 音の高さは root（Hz）からの半音の数で書く。休みは null
 * - 鳴らす処理（AudioEngine）は、この関数の結果を少し先まで予約していく
 */

export interface LoopTrack {
  wave: OscillatorType | 'noise';
  /** 音量（0〜1） */
  volume: number;
  /** 16分音符ごとの音（root からの半音。null は休み） */
  steps: readonly (number | null)[];
  /** 1つの音の長さ（ステップ数。小数も可） */
  length: number;
  /** 音色を整えるフィルター（ノイズは指定がなければ高い音を通す） */
  filter?: { type: BiquadFilterType; freq: number };
  /** 鳴っている間に、高さをこの倍率まで下げる（キックの「ドン」） */
  slideRatio?: number;
}

export interface LoopRecipe {
  /** テンポ（1分あたりの4分音符の数） */
  bpm: number;
  /** 半音 0 の高さ（Hz） */
  root: number;
  /** 曲全体の音量（トラックの音量に掛ける。効果音より控えめにする） */
  volume: number;
  tracks: readonly LoopTrack[];
}

export interface LoopNote {
  track: number;
  /** ループの頭からのステップの番号（くり返しても増え続ける） */
  step: number;
  /** ループの頭からの時刻（秒） */
  at: number;
  /** 長さ（秒） */
  duration: number;
  /** 高さ（Hz。ノイズでは使わない） */
  freq: number;
}

/** 1ステップ（16分音符）の長さ（秒） */
export function stepSeconds(recipe: LoopRecipe): number {
  return 60 / recipe.bpm / 4;
}

/** from 以上 to 未満のステップで鳴る音（ステップ順・同じステップの中はトラック順） */
export function loopNotes(recipe: LoopRecipe, from: number, to: number): LoopNote[] {
  const step = stepSeconds(recipe);
  const notes: LoopNote[] = [];
  for (let s = Math.max(0, from); s < to; s++) {
    recipe.tracks.forEach((track, index) => {
      if (track.steps.length === 0) return;
      const semitone = track.steps[s % track.steps.length];
      if (semitone === null || semitone === undefined) return;
      notes.push({
        track: index,
        step: s,
        at: s * step,
        duration: track.length * step,
        freq: recipe.root * 2 ** (semitone / 12),
      });
    });
  }
  return notes;
}

// ---- 楽譜を書くための小さな道具 ----

/** 1小節（16ステップ）の型に、音の高さを当てはめる（型の 'x' の位置に note を置く） */
export function bar(pattern: string, note: number): (number | null)[] {
  return [...pattern].map((c) => (c === 'x' ? note : null));
}

/** 8分音符で和音の音をたどる（1小節 = 8つ。型は和音の何番目の音か） */
export function arpeggio(chord: readonly number[], order: readonly number[]): (number | null)[] {
  return order.flatMap((i) => [chord[i % chord.length]!, null]);
}
