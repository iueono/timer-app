// 描画：PixiJS で画面を描く（タイトル・キッチン・結果）
// （画面を書きかえるだけ。ラウンドの状態は変えない。操作の受けつけは main.js が行う）
const Draw = (() => {
  const C = CONFIG.COLORS;
  let app = null;
  let scene = null; // いま表示している画面のコンテナ
  let K = null; // キッチン画面の部品

  const init = (pixiApp) => { app = pixiApp; };

  const clearScene = () => {
    if (scene) scene.destroy({ children: true });
    scene = new PIXI.Container();
    app.stage.addChild(scene);
    K = null;
    return scene;
  };

  // ---- 小さな道具 ----
  const text = (str, size, color = C.text, opts = {}) => {
    const t = new PIXI.Text({
      text: str,
      style: {
        fontFamily: opts.mono ? CONFIG.FONT_MONO : CONFIG.FONT,
        fontSize: size,
        fill: color,
        fontWeight: opts.bold ? "700" : "400",
        align: opts.align || "left",
        wordWrap: !!opts.wrap,
        wordWrapWidth: opts.wrap || 0,
        breakWords: true,
        lineHeight: opts.lineHeight,
      },
    });
    if (opts.anchor) t.anchor.set(...opts.anchor);
    return t;
  };

  // ---- 準備中の画面（タイトル画面ができるまでの仮の画面） ----
  const showPlaceholder = (message) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const t = text("同時調理キッチン", 44, C.text, { bold: true, anchor: [0.5, 0.5] });
    t.position.set(W / 2, H / 2 - 30);
    const m = text(message, 18, C.sub, { anchor: [0.5, 0.5], align: "center" });
    m.position.set(W / 2, H / 2 + 30);
    root.addChild(t, m);
  };

  return { init, showPlaceholder };
})();
