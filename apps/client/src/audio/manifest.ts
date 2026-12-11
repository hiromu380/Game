/**
 * サウンドマニフェスト（キー → 音の定義）
 *
 * 画面側は必ずキーで音を鳴らす。本番の音素材に差し替えるときは、kind: 'file' の定義
 * （src にファイルパス）へ書き換えるだけでよい。
 * 現在は仮SEとして、Web Audio API で合成する「レシピ」を使っている（外部素材は使わない）。
 */
import { arpeggio, bar, type LoopRecipe } from './loop';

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
  /** ロケットに部品がはまった（ガシャン。遠景のクレーンが部品を下ろしたとき） */
  | 'rocketClank'
  /** 給料の硬貨が1枚、予算に着いた（ごく短く。1枚ごとに少しずつ高くする） */
  | 'coinTick'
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
  rocketClank: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.18,
      notes: [
        { freq: 196, at: 0, duration: 0.08, slideTo: 92 },
        { freq: 1480, at: 0.012, duration: 0.05 },
        { freq: 1175, at: 0.09, duration: 0.1 },
      ],
    },
  },
  coinTick: {
    kind: 'synth',
    recipe: {
      wave: 'square',
      volume: 0.08,
      notes: [{ freq: 1760, at: 0, duration: 0.035 }],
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

/** BGM のキー */
/** title: タイトル / building: 組み立て中 / boss: 夜（ボス）シフトの組み立て中 / result: ラン終了 */
export type BgmKey = 'title' | 'building' | 'boss' | 'result';

/** BGM の定義: 音声ファイルか、合成のループ（audio/loop.ts の楽譜） */
export type BgmAsset =
  { kind: 'file'; src: string; volume: number } | { kind: 'loop'; recipe: LoopRecipe };

// ---- 仮の BGM（合成）: イ短調、Am → F → C → G の4小節をくり返す ----

/** 4小節の和音（root からの半音。1オクターブ上で鳴らす分散和音用） */
const CHORDS = [
  [12, 15, 19, 24], // Am
  [8, 12, 15, 20], // F
  [15, 19, 22, 27], // C
  [10, 14, 17, 22], // G
] as const;
/** 和音ごとのベースの音（2オクターブの範囲で低く） */
const BASS_ROOTS = [-12, -16, -9, -14] as const;
const ARP_ORDER = [0, 1, 2, 1, 3, 2, 1, 2] as const;
const silence = (bars: number) => Array<null>(bars * 16).fill(null);

const bassLine = (pattern: string) => BASS_ROOTS.flatMap((root) => bar(pattern, root));
const arpLine = CHORDS.flatMap((chord) => arpeggio(chord, ARP_ORDER));
/** 8小節のうち後ろの4小節だけ出てくる短いメロディー（ずっと鳴ると耳につくので） */
const melody = [
  ...silence(4),
  ...[24, null, null, 27, null, null, 31, null, 29, null, 27, null, null, null, null, null],
  ...[24, null, null, null, 20, null, null, null, 22, null, 24, null, null, null, null, null],
  ...[27, null, null, 27, null, null, 31, null, 34, null, 31, null, 29, null, 27, null],
  ...[26, null, null, null, null, null, 22, null, null, null, null, null, null, null, null, null],
];

/** 落ち着いた曲（ラン終了・タイトル）: 打楽器を抜いて、ゆっくり */
const CALM_LOOP: BgmAsset = {
  kind: 'loop',
  recipe: {
    bpm: 84,
    root: 110,
    volume: 0.28,
    tracks: [
      {
        wave: 'triangle',
        volume: 0.2,
        steps: bassLine('x.......x.......'),
        length: 6,
        filter: { type: 'lowpass', freq: 600 },
      },
      {
        wave: 'sine',
        volume: 0.08,
        steps: arpLine,
        length: 2.5,
      },
    ],
  },
};

export const BGM_ASSETS: Record<BgmKey, BgmAsset | null> = {
  // 組み立て中: 工場のリズム（キック・ハイハット・金属音）に、ベースと分散和音
  building: {
    kind: 'loop',
    recipe: {
      bpm: 100,
      root: 110,
      volume: 0.24,
      tracks: [
        {
          wave: 'sine',
          volume: 0.32,
          steps: bar('x.......x.....x.', 0),
          length: 2,
          slideRatio: 0.33,
        },
        {
          wave: 'noise',
          volume: 0.05,
          steps: bar('..x...x...x...x.', 0),
          length: 0.4,
          filter: { type: 'highpass', freq: 6000 },
        },
        {
          wave: 'square',
          volume: 0.018,
          steps: [...bar('.....x.......x..', 36), ...bar('.....x....x..x.x', 36)],
          length: 0.25,
          filter: { type: 'highpass', freq: 1200 },
        },
        {
          wave: 'triangle',
          volume: 0.22,
          steps: bassLine('x..x..x.x...x.x.'),
          length: 1.6,
          filter: { type: 'lowpass', freq: 700 },
        },
        {
          wave: 'triangle',
          volume: 0.06,
          steps: arpLine,
          length: 1.5,
          filter: { type: 'lowpass', freq: 2500 },
        },
        {
          wave: 'square',
          volume: 0.03,
          steps: melody,
          length: 1.8,
          filter: { type: 'lowpass', freq: 1800 },
        },
      ],
    },
  },
  // 夜（ボス）シフト: 同じ和音を速く・低く。キックを詰め、分散和音は16分で刻んで急かす
  boss: {
    kind: 'loop',
    recipe: {
      bpm: 116,
      root: 103.83, // G#2（半音下げて、ふだんの曲と違う響きにする）
      volume: 0.24,
      tracks: [
        {
          wave: 'sine',
          volume: 0.34,
          steps: bar('x...x...x...x.x.', 0),
          length: 2,
          slideRatio: 0.3,
        },
        {
          wave: 'noise',
          volume: 0.045,
          steps: bar('x.x.x.x.x.x.x.x.', 0),
          length: 0.3,
          filter: { type: 'highpass', freq: 7000 },
        },
        {
          wave: 'square',
          volume: 0.02,
          steps: bar('...x.......x..x.', 30),
          length: 0.25,
          filter: { type: 'highpass', freq: 900 },
        },
        {
          wave: 'sawtooth',
          volume: 0.12,
          steps: bassLine('x.x.x.x.x.x.x.x.'),
          length: 1.2,
          filter: { type: 'lowpass', freq: 500 },
        },
        {
          wave: 'triangle',
          volume: 0.05,
          steps: CHORDS.flatMap((chord) =>
            [0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1, 0, 1, 2, 1].map((i) => chord[i]! - 12),
          ),
          length: 0.8,
          filter: { type: 'lowpass', freq: 1600 },
        },
      ],
    },
  },
  // ラン終了・タイトル: 打楽器を抜いて、ゆっくり
  result: CALM_LOOP,
  title: CALM_LOOP,
};
