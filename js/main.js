// 全体の組み立て：画面の切りかえ、キー・クリックの操作、音、くり返し処理
// （config.js → clock.js → draw.js のあとに読み込む）
(async () => {
  // ---- PixiJS の準備 ----
  const app = new PIXI.Application();
  await app.init({
    resizeTo: window,
    background: CONFIG.COLORS.bg,
    antialias: true,
    resolution: window.devicePixelRatio || 1,
    autoDensity: true,
  });
  document.getElementById("app").appendChild(app.canvas);
  // 文字を描く前に Web フォントの読み込みを待つ（読めなくても続ける）
  try {
    await Promise.all([document.fonts.load('16px "Zen Kaku Gothic New"'), document.fonts.load('16px "Chivo Mono"')]);
  } catch (e) { /* 標準のフォントで続ける */ }
  Draw.init(app);

  Draw.showPlaceholder("準備中");
})();
