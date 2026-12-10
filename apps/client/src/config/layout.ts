/**
 * 画面レイアウトの設定
 */
export const LAYOUT = {
  /**
   * この幅以下を「狭い画面」（スマホ縦画面）として扱う。
   * 盤面の下にショップ・手持ちをタブで切り替えて出し、スクロールなしで盤面全体を操作できるようにする
   */
  compactMaxWidthPx: 600,
  /**
   * 横長の画面（PC・Steam Deck・タブレット横）。アプリとして1画面に収め、ページをスクロールさせない:
   * 画面の幅いっぱいを使い、盤面は画面の高さに合わせ、右の列だけをスクロールする
   */
  fitQuery: '(min-width: 821px) and (orientation: landscape)',
  /**
   * 横長で高さが低い画面（Steam Deck の 1280×800・ノートPC）。上に加えて、ショップ・手持ちをタブで切り替え、
   * 見出しなどを詰める
   */
  shortQuery: '(min-width: 821px) and (orientation: landscape) and (max-height: 860px)',
  /** 横長の画面で、盤面の一辺の上限（px）。シフトの情報などは右の列に置き、盤面は画面の高さいっぱいまで使う */
  boardMaxPx: 1400,
  /**
   * 盤面の描画の細かさ（解像度）の上限。盤面は CSS で拡大して表示するので、表示の大きさに合わせて細かく描く
   * （1920×1080 で約1.6倍、2560×1440 で約2.2倍に拡大される。合わせないと文字や輪郭がぼやける）
   */
  boardMaxResolution: 3,
  /**
   * 大きな画面での拡大（boot/uiScale.ts）。PC 版は baseWidth×baseHeight を基準に作り、
   * それより大きな画面ではページ全体を拡大する（step 刻み・max まで）
   */
  uiScale: { baseWidth: 1920, baseHeight: 1080, max: 2, step: 0.05 },
  /**
   * タイトルのベルトコンベア（ui/title/TitleBackdrop.tsx）: 1周に並べるパーツの最少数と、1個分進む秒数。
   * 1周の長さ（1個 68px）が画面の幅より短いと右側が空くので、拡大後の最も広い画面（21:9 で約 2700px）より長くする
   */
  titleBelt: { minItems: 42, secondsPerItem: 3 },
  /** ラン終了画面の「解放の目標」で最初から見せる数（近い順。残りはたたむ） */
  runEndGoalCount: 4,
} as const;
