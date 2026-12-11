/**
 * 連鎖演出の閾値と強さ（演出の調整はこのファイルだけで行う）
 *
 * 「桁数」は出荷した値の桁数（例: 12,345 は 5 桁）。値が大きいほど、連鎖が長いほど派手になる。
 * 時間の流れ（溜め・加速・ピークの止め・上限時間・光の回数）は choreography にまとめる。
 */
import type { PartId } from '@chain-factory/sim';
import { hex, INK, SIGNAL_TIERS } from '../assets/palette';

/**
 * パーツが発動したときの動き
 * pulse: ふくらんで戻る（既定） / spin: 1回転する / squash: 上から押しつぶされる / bulge: 大きくふくらむ /
 * hop: 跳ねる / wiggle: 左右に揺れる
 */
export type PartMotion = 'pulse' | 'spin' | 'squash' | 'bulge' | 'hop' | 'wiggle';

export const EFFECTS_CONFIG = {
  /** カットイン: 特に大きな出荷のときに、画面を横切る帯を出す */
  cutIn: {
    /** この桁数以上の出荷で出す（1回の再生で、より大きな桁のときだけ再表示） */
    minShipDigits: 6,
    /** 表示の長さ（実時間ミリ秒） */
    durationMs: 1300,
  },

  /** 画面の揺れ（px） */
  shake: {
    /** この桁数以上の出荷から揺らす */
    minShipDigits: 3,
    /** 1桁増えるごとの揺れ幅 */
    perDigit: 2,
    /** 爆発ドラム缶の揺れ幅 */
    barrel: 10,
    max: 18,
  },

  /** パーティクルの数 */
  particles: {
    /** 出荷: 基本数 + 桁数 × perDigit */
    shipBase: 6,
    shipPerDigit: 3,
    /** 爆発ドラム缶 */
    barrelSparks: 18,
    barrelSmoke: 6,
    max: 40,
    /** 同時に出せるパーティクルの上限（使い回し。board/fx/particlePool.ts） */
    maxAlive: 240,
  },

  /** 組み立て中の手応え（パーツを置く・外す・回す）。演出の強さ「弱」では出さない */
  placement: {
    /** 置いたパーツが弾んで出てくる長さ（ミリ秒） */
    popMs: 220,
    /** 回したパーツが弾む長さ（ミリ秒） */
    nudgeMs: 140,
    /** 外したマスに出る土ぼこりの数と長さ */
    dust: 5,
    dustMs: 380,
    /** 一度にこれより多くのマスが変わったとき（片付け・読み込み）は、手応えの演出をしない */
    maxCells: 2,
    /** 回したパーツの本体が90度回る長さ（ミリ秒） */
    spinMs: 200,
    /** 置いたときに床から舞う土ぼこりの数と長さ */
    landingDust: 4,
    landingMs: 300,
    /** となりの効果量が変わったバッジが弾む長さ（ミリ秒）と、一度に弾ませる最大のマス数 */
    badgePopMs: 320,
    maxRebadged: 8,
  },

  /** パーツごとの発動の動き（書いていないパーツは pulse）。tick が短いときは出さない */
  partMotion: {
    gear: 'spin',
    chainMeter: 'spin',
    turntable: 'spin',
    press: 'squash',
    merger: 'squash',
    barrel: 'bulge',
    piggyBank: 'hop',
    junkbot: 'hop',
    dock: 'hop',
    reflector: 'wiggle',
    rebooter: 'wiggle',
    coil: 'wiggle',
    coinSorter: 'hop',
    relay: 'wiggle',
    battery: 'bulge',
    sorter: 'wiggle',
  } as Partial<Record<PartId, PartMotion>>,

  /** 出荷の箱（出荷口から画面上部の出荷量へ飛ぶ。ui/ShipFlights.tsx） */
  shipFlight: {
    durationMs: 620,
    /** 飛ぶ前に持ち上がる高さ（px） */
    liftPx: 26,
    /** 着いたときに出荷量の数字が弾む長さ */
    bumpMs: 180,
    /** 同時に飛ばす数の上限（演出「中」は半分） */
    maxAlive: 10,
    /** 1 tick に飛ばす数の上限（同じ tick に多くの出荷口が動いても、箱だらけにしない） */
    maxPerTick: 4,
  },

  /** 盤面の光（board/lighting.ts）: 作業灯の暖かい光と、端ほど暗くする周辺減光 */
  lighting: {
    /** 作業灯の中心の高さ（盤面の高さに対する割合。0 = 上端） */
    keyLightY: 0.18,
    /** 作業灯の色（palette.ts の FX_COLORS.workLamp）と、中心の不透明度 */
    keyLightAlpha: 0.22,
    /** 盤面の四隅の暗さ（不透明度） */
    vignetteAlpha: 0.55,
    /** パーツの影（床に落ちる楕円）。ずらす量（px）と濃さ */
    partShadowOffset: { x: 3, y: 7 },
    partShadowAlpha: 0.3,
    /** パーツの厚み（同じ絵を暗く塗って右下にずらす量と濃さ） */
    partDepth: { x: 2, y: 3 },
    partDepthAlpha: 0.75,
    /** 組み立て中の残り発動回数の点の不透明度（再生中は 1。盤面の上を静かにする） */
    idlePipAlpha: 0.45,
  },

  /** シフトの始まりの見出し（ui/ShiftBanner.tsx）の表示の長さ（ミリ秒） */
  shiftBanner: { durationMs: 1700 },

  /**
   * 本編を全部クリアしたときのロケット打ち上げ（ui/LaunchSequence.tsx）。値は場面の開始からのミリ秒。
   * 演出の強さが「最小」のときは出さない
   */
  launch: {
    /** カウントダウン「3」「2」「1」を出す時刻 */
    countdownAtMs: [900, 1650, 2400],
    /** 点火（炎・煙・揺れ・地響き） */
    ignitionAtMs: 3150,
    /** 上昇を始める */
    liftoffAtMs: 3700,
    /** 上昇にかける時間 */
    riseMs: 2200,
    /** 「打ち上げ成功！」と合計出荷量 */
    successAtMs: 6100,
    /** 場面を閉じてラン終了画面へ */
    doneAtMs: 9600,
    /** 場面を閉じるときのフェードアウト */
    fadeOutMs: 500,
    /** 開いてすぐの操作では飛ばさない（本番のスイッチを押した勢いで消えないように） */
    skippableAfterMs: 400,
  },

  /** 買ったパーツがショップから手持ちへ飛ぶ時間（ui/partFlight.ts） */
  partFlightMs: 420,

  /** ショップ・手持ちのパーツにマウスを乗せてから説明カード（ui/PartTip.tsx）を出すまで（ミリ秒） */
  partTipDelayMs: 220,

  /** ラン終了画面で「自己ベスト更新！」の判子が押される音の時刻（styles.css の records-stamp の遅れに合わせる） */
  newRecordSoundDelayMs: 600,

  /** 夜（ボス）シフトの開始を知らせる警報の帯（ui/ShiftBanner.tsx）の長さ（ミリ秒） */
  bossAlertMs: 2800,
  /** 実績解除の知らせ（Web 版。Steam 版はオーバーレイが出す）を1つ出しておく時間（ミリ秒） */
  achievementToastMs: 3600,

  /**
   * ノルマの節目（再生中）: ノルマを超えたあと、合計がノルマの step 倍・step² 倍…に届くたびに「ノルマ×10！」を出す。
   * 段が上がるほど大きく・色が変わり、音も高くなる。max 段まで（1回の再生で同じ段は1回だけ）
   */
  quotaMilestones: {
    step: 10,
    max: 8,
    /** ノルマを超えたのと同じ出荷で節目にも届いたときは、ノルマ突破の帯のあとに出す（ミリ秒） */
    afterCrossMs: 380,
    /** 1回の出荷で何段も上がったときは、1段ずつこの間隔で数え上げる（ミリ秒。前の段の文字は次の段に置き換わる） */
    stepGapMs: 130,
    /** 表示の長さ（ミリ秒）・文字の大きさ（1段目と、1段ごとに足す大きさ）・1段ごとに上げる音の高さ（半音） */
    durationMs: 1000,
    fontSize: 40,
    fontSizePerLevel: 6,
    semitonesPerLevel: 2,
  },

  /** 結果パネルで「ノルマの ○ 倍」を出す下限（この倍率以上のときだけ出す） */
  quotaMultipleMin: 2,

  /** 日が変わる朝の暗転（ui/ShiftBanner.tsx）の長さ（ミリ秒） */
  dayCurtainMs: 2800,
  /** 今日の出来事を選べるようになる時点（日の暗転の長さに対する割合。幕が明けかけるころ） */
  dayEventReadyAt: 0.7,

  /** 予算が増減したときに浮かぶ数字（ui/Hud.tsx）の長さ（ミリ秒） */
  budgetPopMs: 900,

  /**
   * 給料の硬貨（ui/Hud.tsx・state/payslipCoins.ts）: シフトの始まりに予算が増えたら、給料明細の合計から
   * 画面上部の予算へ硬貨が弧を描いて飛び、着くたびに予算の数字が増える。演出の強さ「弱」・動きを減らす設定では出さない
   */
  payslipCoins: {
    /** 硬貨の枚数（増えた額の桁に応じて増やす。下限と上限） */
    minCoins: 3,
    maxCoins: 10,
    /** シフトが変わってから1枚目が飛び立つまで（始業のチャイムのあと。ミリ秒） */
    startDelayMs: 380,
    /** 2日目以降の朝は、暗転が明け始めてから飛ばす（暗転の長さ dayCurtainMs に対する割合） */
    dayStartDelayRatio: 0.62,
    /** 1枚が飛ぶ時間と、次の1枚が飛び立つまでの間隔（ミリ秒） */
    flightMs: 560,
    staggerMs: 70,
    /** 弧の高さ（px）と、飛び立つ位置のばらつき（px） */
    arcPx: 90,
    spreadPx: 28,
    /** 給料明細の位置を覚えておく長さ（これより古ければ画面の中央から飛ばす。ミリ秒） */
    sourceMaxAgeMs: 4000,
    /** 着いたときに予算の数字を弾ませる長さ（ミリ秒） */
    bumpMs: 160,
  },

  /**
   * ロケットの部品がはまる演出（ui/WorkshopBackdrop.tsx）: シフトの始まりに部品が増えたら、遠景のクレーンが
   * 部品を下ろし、ロケットがガシャンと沈んで火花が散る。給料の硬貨（payslipCoins）が飛び立ってから少しあと
   */
  rocketAttach: {
    /** 硬貨が飛び立ってから部品がはまるまで（ミリ秒） */
    afterCoinsMs: 1100,
    /** 沈んで戻るまでの長さ（ミリ秒） */
    durationMs: 620,
    /** 火花の数 */
    sparks: 8,
    /** クレーンの綱が下りきるまでの長さ（はまる瞬間に下りきる。styles.css の cable-lower と合わせる。ミリ秒） */
    cableLowerMs: 500,
  },

  /** ショップの品物が入れ替わるとき、1つずつ並べる間隔（ミリ秒） */
  shopStaggerMs: 45,

  /** 待機中の動き（board/ambient.ts）: 作業灯の光の中を漂うほこりと、パーツの小さな動き */
  ambient: {
    /** ほこりの粒の数・いちばん明るいときの不透明度・漂う速さ（px/秒） */
    motes: 28,
    moteAlpha: 0.7,
    moteSpeed: 7,
    /** ギア・連鎖メーターが待機中に回る速さ（度/秒） */
    spinDegPerSec: 14,
    /** ロボ・貯金箱などが上下に揺れる幅（px）と周期（ミリ秒） */
    bobPx: 1.8,
    bobPeriodMs: 2600,
    /** 待機中の動きだけのときの描画の上限（フレーム/秒。CPU・電池を使いすぎない） */
    fps: 30,
  },

  /** 再生後に残す「信号が通った道すじ」（線の太さは通った本数で増える） */
  /** 再生後の「途切れた理由」のマーカー */
  breakMarkers: {
    /** マーカーがこの数を超えたら、文字の吹き出しをやめて小さな丸（理由の色＋件数）にする（盤面が埋まらないように） */
    compactAbove: 8,
  },

  trace: {
    alpha: 0.5,
    baseWidth: 3,
    /** 1本増えるごとの太さと、太さの上限 */
    widthPerSignal: 1.2,
    maxWidth: 9,
    /** 向きを示す矢じりの大きさ（px） */
    arrowSize: 7,
  },

  /** 信号の尾（動いた跡に残る小さな点）。tick が短いとき・演出の強さ「弱」では出さない */
  trail: {
    /** 1マス動くあいだに残す点の数 */
    dots: 4,
    /** 点が消えるまでの長さ（ミリ秒。ゆっくり再生しているときは、移動の長さに合わせて延ばす） */
    fadeMs: 320,
    /** 出た瞬間の不透明度と大きさ（倍率。消えるにつれて endScale まで縮む） */
    alpha: 0.7,
    startScale: 2.1,
    endScale: 0.6,
    /** 同時に出せる点の上限（使い回し） */
    maxAlive: 120,
  },

  /** 連鎖数カウンター: この連鎖数に達したら大きく弾ませて色を変える */
  chainCounter: {
    /** 表示を始める連鎖数 */
    showFrom: 3,
    milestones: [10, 20, 30, 50, 100],
    colors: [INK.white, ...SIGNAL_TIERS.slice(0, 5)].map(hex),
    /** 再生が終わったあと: holdMs だけ見せてから fadeMs で消す（左上のパーツを隠したままにしない） */
    afterFinish: { holdMs: 1200, fadeMs: 400 },
  },

  /**
   * 演出の強さ（設定画面で選ぶ。full = 強・reduced = 中・minimal = 弱）。数値は揺れ・パーティクルの倍率。
   * minimal ではカットインも出さない
   */
  strength: { full: 1, reduced: 0.5, minimal: 0 },

  /** 画面上部の出荷量のカウントアップの長さ（ミリ秒。ui/useCountUp.ts） */
  countUpMs: 450,

  /**
   * 連鎖の演出の流れ（playback/choreography.ts）。時間はすべて再生速度 1x のときのミリ秒
   */
  choreography: {
    /** 押した直後の溜め（光が集まり、低い音が鳴る）。強さごと */
    windupMs: { full: 420, reduced: 250, minimal: 0 },
    /** 1 tick の長さ: 最初は baseTickMs、連鎖が1つ進むごとに accelPercent% に縮み、minTickMs で止まる */
    tempo: { baseTickMs: 320, accelPercent: 94, minTickMs: 110 },
    /**
     * 演出全体（溜めとピーク・スタンプを除く）の上限。これを超える連鎖は、tick を一律に短くし（compressedMinTickMs まで）、
     * それでも収まらない分は要所（最後の出荷の少し前）まで一気に進める
     */
    maxTotalMs: 8000,
    compressedMinTickMs: 40,
    /** 要所まで一気に進めたあと、最後に見せる長さ */
    tailMs: 1800,
    /** ピーク（最後の出荷）で一瞬止める長さ。強さごと */
    hitstopMs: { full: 110, reduced: 60, minimal: 0 },
    /**
     * 試運転の流れ: 置き方を確かめるためのものなので、溜め・ピークの止めを省き、連鎖を速めに流し、上限も短くする
     * （本番は見せ場なので全部見せる）。tempoScale は tick の長さに掛ける倍率
     */
    trial: { tempoScale: 0.6, maxTotalMs: 4000, stampMs: 450 },
    /** 最後の「ドン」（合計の表示）の長さ */
    stampMs: 900,
    /** 盤面の光（ピーク・ノルマ超え・桁上がり）の強さ。不透明度の上限（強さごと）と、1回の長さ */
    flash: { alpha: { full: 0.35, reduced: 0.2, minimal: 0 }, durationMs: 260 },
    /** 点滅の上限（光過敏性への配慮）: 1秒あたりの回数 */
    maxFlashesPerSecond: 3,
    /** 撮影モードの「ピークから再生」: ピークの何ミリ秒前から見せるか（X の動画で最初の2秒に山場を入れる） */
    capturePeakLeadMs: 1500,
    /** 倍率の数字（×2・+8）を浮かべる数の上限と、同じ時刻に重ならない間隔 */
    multiplierPops: { max: 30, minGapMs: 45 },
    /** 連鎖の音: 1連鎖ごとに半音上がる（上限あり）。stepsPerTimbre 段ごとに音色を変える */
    notes: { maxSemitones: 24, stepsPerTimbre: 8, timbres: 3 },
  },
} as const;

export type EffectStrength = keyof typeof EFFECTS_CONFIG.strength;
