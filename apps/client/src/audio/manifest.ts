/**
 * サウンドマニフェスト（キー → 音の定義）
 *
 * 画面側は必ずキーで音を鳴らす。本番の音素材に差し替えるときは、kind: 'file' の定義
 * （src にファイルパス）へ書き換えるだけでよい。
 * 現在は仮SEとして、Web Audio API で合成する「レシピ」を使っている（外部素材は使わない）。
 */

/** 合成する音の1つの音符 */
export interface SynthNote {
  /** 周波数（Hz） */
  freq: number;
  /** 鳴り始め（秒。音の先頭からの時間） */
  at: number;
  /** 長さ（秒） */
  duration: number;
  /** 終わりの周波数（指定するとその高さへ滑らかに変わる） */
  slideTo?: number;
}

export interface SynthRecipe {
  /** 波形。noise はホワイトノイズ（爆発など） */
  wave: OscillatorType | 'noise';
  notes: SynthNote[];
  /** 音量（0〜1） */
  volume: number;
}

export type SoundAsset =
  | { kind: 'synth'; recipe: SynthRecipe }
  | {
      kind: 'file';
      /** 音声ファイルのパス（public/ からの相対） */
      src: string;
      volume: number;
    };

/** 効果音のキー */
export type SoundKey =
  | 'place'
  | 'rotate'
  | 'buy'
  | 'sell'
  | 'reroll'
  | 'returnPart'
  | 'error'
  | 'tick'
  | 'ship'
  | 'explode'
  | 'windup'
  | 'chain0'
  | 'chain1'
  | 'chain2'
  | 'digitUp'
  | 'floor'
  | 'quotaCross'
  | 'peak'
  | 'stamp'
  | 'quotaMet'
  | 'runFailed'
  | 'runCleared'
  | 'unlock'
  | 'shiftStart'
  | 'bossAlert'
  /** 再生の始まりの掛け声（稼働開始！） */
  | 'callout'
  /** ノルマ突破でボルトが飛び出す声（短い鳴き声） */
  | 'boltCheer'
  | 'countBeep'
  | 'launch'
  | 'newRecord'
  | 'synergy'
  /** 結果パネルが出てくる */
  | 'resultIn'
  /** シフトの始まりに予算（報酬・収入）が入った */
  | 'coinUp'
  /** ボタンにマウスが乗った（ごく小さく） */
  | 'uiHover'
  /** メニューのボタンを押した（ゲームの操作のボタンは、それぞれの音を鳴らす） */
  | 'uiClick';

export const SOUND_ASSETS: Record<SoundKey, SoundAsset> = {
  // ---- 組み立て操作 ----
  place: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.25,
      notes: [
        { freq: 330, at: 0, duration: 0.06 },
        { freq: 494, at: 0.05, duration: 0.07 },
      ],
    },
  },
  rotate: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.3,
      notes: [{ freq: 600, at: 0, duration: 0.05, slideTo: 900 }],
    },
  },
  buy: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.22,
      notes: [
        { freq: 988, at: 0, duration: 0.06 },
        { freq: 1319, at: 0.06, duration: 0.12 },
      ],
    },
  },
  sell: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.22,
      notes: [
        { freq: 1319, at: 0, duration: 0.06 },
        { freq: 880, at: 0.06, duration: 0.1 },
      ],
    },
  },
  reroll: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.3,
      notes: [{ freq: 400, at: 0, duration: 0.15, slideTo: 1200 }],
    },
  },
  returnPart: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.3,
      notes: [{ freq: 700, at: 0, duration: 0.08, slideTo: 350 }],
    },
  },
  error: {
    kind: 'synth',
    recipe: {
      wave: 'sawtooth',
      volume: 0.15,
      notes: [
        { freq: 180, at: 0, duration: 0.12 },
        { freq: 140, at: 0.1, duration: 0.14 },
      ],
    },
  },

  // ---- 工場内放送 ----
  shiftStart: {
    kind: 'synth',
    recipe: {
      wave: 'sine',
      volume: 0.16,
      notes: [
        { freq: 659, at: 0, duration: 0.16 },
        { freq: 784, at: 0.2, duration: 0.22 },
      ],
    },
  },
  // ---- 盛り上げ（再生の始まり・ノルマ突破・結果・予算） ----
  /** 掛け声「稼働開始！」: 上がっていく3音＋伸ばす1音（工場の始業ベルのつもり） */
  callout: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.16,
      notes: [
        { freq: 523, at: 0, duration: 0.06 },
        { freq: 659, at: 0.06, duration: 0.06 },
        { freq: 784, at: 0.12, duration: 0.06 },
        { freq: 1047, at: 0.18, duration: 0.2 },
      ],
    },
  },
  /** ボルトの喜ぶ声: 跳ね上がる電子音を2回 */
  boltCheer: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.22,
      notes: [
        { freq: 900, at: 0, duration: 0.08, slideTo: 1500 },
        { freq: 1100, at: 0.11, duration: 0.1, slideTo: 1900 },
      ],
    },
  },
  /** ロケット打ち上げのカウントダウン（3・2・1）の電子音 */
  countBeep: {
    kind: 'synth',
    recipe: { wave: 'square', volume: 0.16, notes: [{ freq: 880, at: 0, duration: 0.12 }] },
  },
  /** ロケットの点火: 低くうなる地響きが長く尾を引く */
  launch: {
    kind: 'synth',
    recipe: { wave: 'noise', volume: 0.4, notes: [{ freq: 0.6, at: 0, duration: 2.6 }] },
  },
  /** となりのパーツの効果量が増えた（つながった）: 短く上がる2音。増えたマスが多いほど高く鳴らす */
  synergy: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.14,
      notes: [
        { freq: 784, at: 0, duration: 0.05 },
        { freq: 1175, at: 0.05, duration: 0.09 },
      ],
    },
  },
  /** 自己ベスト更新の判子: 高い音の3連打 */
  newRecord: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.18,
      notes: [
        { freq: 1319, at: 0, duration: 0.07 },
        { freq: 1568, at: 0.08, duration: 0.07 },
        { freq: 2093, at: 0.16, duration: 0.22 },
      ],
    },
  },
  /** 結果パネルが下から出てくる「シュッ」 */
  resultIn: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.14,
      notes: [{ freq: 220, at: 0, duration: 0.12, slideTo: 660 }],
    },
  },
  /** 予算が入った: 明るい硬貨の音を2つ */
  coinUp: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.14,
      notes: [
        { freq: 1568, at: 0, duration: 0.05 },
        { freq: 2093, at: 0.06, duration: 0.12 },
      ],
    },
  },
  uiHover: {
    kind: 'synth',
    recipe: { wave: 'triangle', volume: 0.05, notes: [{ freq: 1320, at: 0, duration: 0.025 }] },
  },
  uiClick: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.14,
      notes: [{ freq: 520, at: 0, duration: 0.04, slideTo: 820 }],
    },
  },
  bossAlert: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.12,
      notes: [
        { freq: 220, at: 0, duration: 0.14 },
        { freq: 220, at: 0.23, duration: 0.14 },
        { freq: 165, at: 0.46, duration: 0.28 },
      ],
    },
  },

  // ---- 再生中（音程は連鎖数に応じて上げる） ----
  tick: {
    kind: 'synth',
    recipe: { wave: 'triangle', volume: 0.12, notes: [{ freq: 440, at: 0, duration: 0.04 }] },
  },
  ship: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.2,
      notes: [
        { freq: 784, at: 0, duration: 0.05 },
        { freq: 1175, at: 0.05, duration: 0.05 },
        { freq: 1568, at: 0.1, duration: 0.12 },
      ],
    },
  },
  explode: {
    kind: 'synth',
    recipe: { wave: 'noise', volume: 0.35, notes: [{ freq: 1, at: 0, duration: 0.35 }] },
  },

  // ---- 連鎖の演出（playback/choreography.ts の命令で鳴らす） ----
  /** 溜め: 低い音がせり上がる */
  windup: {
    kind: 'synth',
    recipe: {
      wave: 'sawtooth',
      volume: 0.12,
      notes: [{ freq: 110, at: 0, duration: 0.4, slideTo: 220 }],
    },
  },
  /**
   * 連鎖の音階（1連鎖ごとに半音上げて鳴らす）。8段ごとに音色を変え、進むほど明るく厚くする
   */
  chain0: {
    kind: 'synth',
    recipe: { wave: 'triangle', volume: 0.16, notes: [{ freq: 523, at: 0, duration: 0.07 }] },
  },
  chain1: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.1,
      notes: [
        { freq: 523, at: 0, duration: 0.06 },
        { freq: 784, at: 0.03, duration: 0.06 },
      ],
    },
  },
  chain2: {
    kind: 'synth',
    recipe: {
      wave: 'sawtooth',
      volume: 0.09,
      notes: [
        { freq: 523, at: 0, duration: 0.05 },
        { freq: 659, at: 0.025, duration: 0.05 },
        { freq: 784, at: 0.05, duration: 0.07 },
      ],
    },
  },
  /** 合計の単位が変わった（K → M → B） */
  digitUp: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.18,
      notes: [
        { freq: 1047, at: 0, duration: 0.06 },
        { freq: 1568, at: 0.06, duration: 0.06 },
        { freq: 2093, at: 0.12, duration: 0.16 },
      ],
    },
  },
  /** 床の効果を受けた（金属の板を叩く短い2音。床の種類で音程を変える） */
  floor: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.2,
      notes: [
        { freq: 660, at: 0, duration: 0.05 },
        { freq: 990, at: 0.05, duration: 0.09 },
      ],
    },
  },
  /** ノルマを超えた瞬間 */
  quotaCross: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.26,
      notes: [
        { freq: 784, at: 0, duration: 0.08 },
        { freq: 988, at: 0.08, duration: 0.08 },
        { freq: 1175, at: 0.16, duration: 0.08 },
        { freq: 1568, at: 0.24, duration: 0.22 },
      ],
    },
  },
  /** ピーク（最後の出荷で一瞬止めたとき） */
  peak: {
    kind: 'synth',
    recipe: {
      wave: 'noise',
      volume: 0.3,
      notes: [{ freq: 1, at: 0, duration: 0.18 }],
    },
  },
  /** 合計の「ドン」 */
  stamp: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.22,
      notes: [
        { freq: 131, at: 0, duration: 0.12, slideTo: 98 },
        { freq: 1047, at: 0.05, duration: 0.2 },
      ],
    },
  },

  // ---- 結果 ----
  quotaMet: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.22,
      notes: [
        { freq: 523, at: 0, duration: 0.1 },
        { freq: 659, at: 0.1, duration: 0.1 },
        { freq: 784, at: 0.2, duration: 0.1 },
        { freq: 1047, at: 0.3, duration: 0.3 },
      ],
    },
  },
  runCleared: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.22,
      notes: [
        { freq: 523, at: 0, duration: 0.12 },
        { freq: 659, at: 0.12, duration: 0.12 },
        { freq: 784, at: 0.24, duration: 0.12 },
        { freq: 1047, at: 0.36, duration: 0.12 },
        { freq: 1319, at: 0.48, duration: 0.12 },
        { freq: 1568, at: 0.6, duration: 0.5 },
      ],
    },
  },
  runFailed: {
    kind: 'synth',
    recipe: {
      wave: 'sawtooth',
      volume: 0.18,
      notes: [
        { freq: 392, at: 0, duration: 0.2 },
        { freq: 330, at: 0.2, duration: 0.2 },
        { freq: 262, at: 0.4, duration: 0.5, slideTo: 196 },
      ],
    },
  },
  unlock: {
    kind: 'synth',
    recipe: {
      wave: 'triangle',
      volume: 0.3,
      notes: [
        { freq: 880, at: 0, duration: 0.08 },
        { freq: 1109, at: 0.08, duration: 0.08 },
        { freq: 1319, at: 0.16, duration: 0.25 },
      ],
    },
  },
};

/** BGM のキー（仕組みのみ。曲はまだ入れていない） */
export type BgmKey = 'building' | 'result';

/** BGM の定義。曲を入れるときは { kind: 'file', src, volume } を設定する */
export const BGM_ASSETS: Record<BgmKey, SoundAsset | null> = {
  building: null,
  result: null,
};
