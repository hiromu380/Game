/**
 * 操作の設定
 */
export const INPUT_CONFIG = {
  /** この時間（ミリ秒）押し続けたら長押し（スマホで「手持ちに戻す」） */
  longPressMs: 500,
  /** この距離（盤面のピクセル）以上動かしたらドラッグ（置いたパーツを別のマスへ動かす） */
  dragThresholdPx: 10,
  /** マウスホイールで置く向きを回す間隔（ミリ秒）。これより短い間のホイールは1回にまとめる */
  wheelRotateIntervalMs: 90,
  /** 「元に戻す」（Ctrl+Z）で戻せる操作の数 */
  undoLimit: 50,
} as const;
