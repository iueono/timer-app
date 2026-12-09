// 設定：アプリ全体で使う決まった値をまとめる（処理は書かない）
const CONFIG = {
  // 色
  COLORS: {
    bg: 0x1b1512,
    counter: 0x2a211c,
    stove: 0x3a3a40,
    pan: 0x1c1c20,
    panRim: 0x55555e,
    lid: 0xc9ced8,
    text: 0xfff6e8,
    sub: 0xbfae9c,
    accent: 0xffb14a,
    early: 0x6fb7ff, // 早すぎ
    late: 0xff6b5b, // 遅すぎ
    perfect: 0x7ee08a,
  },
  FONT: ["Zen Kaku Gothic New", "Hiragino Sans", "Meiryo", "sans-serif"],
  // 等幅フォント。最後の monospace だけに頼ると PixiJS の文字幅の計算がずれて文字が欠けるので、実在するフォントを並べる
  FONT_MONO: ["Chivo Mono", "Menlo", "Consolas", "DejaVu Sans Mono", "Courier New", "monospace"],

};
