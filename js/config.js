// 設定：アプリ全体で使う決まった値をまとめる
const CONFIG = {
  // 文字盤のリング（SVG の円の半径と、円周の長さ）
  RING_RADIUS: 88,
  RING_LENGTH: 2 * Math.PI * 88,

  // 文字盤の目盛り（60本、5本ごとに長い目盛り）
  TICK_COUNT: 60,
  TICK_LONG_EVERY: 5,

  // タイマー
  TIMER_DEFAULT_MS: 180000, // 最初は3分
  TIMER_PLUS_MS: 60000, // 「+1分」で足す時間
  TIMER_MAX: { h: 99, m: 59, s: 59 }, // 入力できる最大値
  TIMER_MAX_MS: 99 * 3600000 + 59 * 60000 + 59000,

  // ストップウォッチのリングが1周する時間
  SW_RING_MS: 60000,

  // バックグラウンドでも終了を検知するための確認間隔
  CHECK_INTERVAL_MS: 250,

  // 時間になったときのチャイム
  CHIME_FREQS: [880, 1175],
  CHIME_REPEAT: 3,
};
