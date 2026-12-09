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
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerpColor = (c1, c2, t) => {
    const r = Math.round(lerp((c1 >> 16) & 255, (c2 >> 16) & 255, t));
    const g = Math.round(lerp((c1 >> 8) & 255, (c2 >> 8) & 255, t));
    const b = Math.round(lerp(c1 & 255, c2 & 255, t));
    return (r << 16) | (g << 8) | b;
  };
  // 焼き加減 d（-1 生 … 0 ちょうど … +1 焦げ）に応じた色
  const cookColor = (palette, d) => (d < 0 ? lerpColor(palette.ok, palette.raw, -d) : lerpColor(palette.ok, palette.burnt, d));
  const PALETTE = {
    bun: { raw: 0xf4e6c3, ok: 0xd99540, burnt: 0x2e1c10 },
    patty: { raw: 0xd0606a, ok: 0x6e3b22, burnt: 0x1a120e },
    cheese: { raw: 0xffe27a, ok: 0xffc23a, burnt: 0xc9771e },
    bacon: { raw: 0xf0a0a0, ok: 0xb9512e, burnt: 0x2a1610 },
  };
  const VERDICT_COLOR = { perfect: C.perfect, early: C.early, late: C.late };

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

  // 押せるボタン（main.js が .on("pointertap", …) をつける）
  const button = (label, w, h, opts = {}) => {
    const b = new PIXI.Container();
    const bg = new PIXI.Graphics();
    const paint = (hover) => {
      bg.clear().roundRect(-w / 2, -h / 2, w, h, 14)
        .fill({ color: opts.primary ? C.accent : 0x3b2f28, alpha: hover ? 1 : 0.92 })
        .stroke({ width: 2, color: opts.primary ? 0xffd08a : 0x5a4a40 });
    };
    paint(false);
    const t = text(label, opts.size || 20, opts.primary ? 0x2a1a0c : C.text, { bold: true, anchor: [0.5, 0.5] });
    if (opts.sub) {
      t.y = -h * 0.3;
      const s = text(opts.sub, 13, opts.primary ? 0x4a3018 : C.sub, { anchor: [0.5, 0.5], align: "center", wrap: w - 20, lineHeight: 18 });
      s.y = h * 0.14;
      b.addChild(bg, t, s);
    } else {
      b.addChild(bg, t);
    }
    b.eventMode = "static";
    b.cursor = "pointer";
    b.on("pointerover", () => paint(true)).on("pointerout", () => paint(false));
    return b;
  };

  // ---- 食材（横から見た形）。(x, y) は食材の下の中心、w は幅。描いた高さを返す ----
  const drawBunBottom = (g, x, y, w, d) => {
    const h = w * 0.15;
    g.roundRect(x - w / 2, y - h, w, h, h * 0.45).fill(cookColor(PALETTE.bun, d));
    g.rect(x - w / 2 + 4, y - h, w - 8, h * 0.22).fill({ color: 0xffffff, alpha: 0.12 });
    return h;
  };
  const drawBunTop = (g, x, y, w, d) => {
    const h = w * 0.36;
    g.moveTo(x - w / 2, y)
      .bezierCurveTo(x - w / 2, y - h * 1.3, x + w / 2, y - h * 1.3, x + w / 2, y)
      .closePath()
      .fill(cookColor(PALETTE.bun, d));
    // ゴマ
    const seeds = [[-0.25, 0.55], [-0.05, 0.75], [0.18, 0.6], [0.32, 0.35], [-0.36, 0.3], [0.05, 0.42]];
    for (const [sx, sy] of seeds) {
      g.ellipse(x + sx * w, y - sy * h, w * 0.025, w * 0.012).fill({ color: 0xfff3d6, alpha: d > 0.7 ? 0.35 : 0.9 });
    }
    return h;
  };
  const drawPatty = (g, x, y, w, d) => {
    const pw = w * 1.04;
    const h = w * 0.17;
    g.roundRect(x - pw / 2, y - h, pw, h, h * 0.4).fill(cookColor(PALETTE.patty, d));
    if (d > -0.5) {
      // 焼き目
      for (let i = -2; i <= 2; i++) {
        const gx = x + i * pw * 0.17;
        g.moveTo(gx - w * 0.04, y - h * 0.2).lineTo(gx + w * 0.04, y - h * 0.8)
          .stroke({ width: Math.max(1, w * 0.012), color: 0x000000, alpha: 0.35 });
      }
    }
    if (d > 0.8) g.circle(x + pw * 0.3, y - h * 1.6, w * 0.03).fill({ color: 0x555555, alpha: 0.5 }); // 煙
    return h;
  };
  const drawCheese = (g, x, y, w, d) => {
    const cw = w * 1.02;
    const h = Math.max(2, w * 0.045);
    const color = cookColor(PALETTE.cheese, d);
    if (d < -0.3) {
      // 溶けていない: かたい四角が少し浮いている
      g.rect(x - cw * 0.55, y - h * 1.6, cw * 1.1, h).fill(color);
      return h * 1.6;
    }
    g.rect(x - cw / 2, y - h, cw, h).fill(color);
    // とろけて垂れる。焼きすぎるほど長く、たくさん
    const drips = d < 0.3 ? 3 : 5;
    const len = w * (0.06 + Math.max(0, d) * 0.22);
    for (let i = 0; i < drips; i++) {
      const dx = x - cw / 2 + cw * ((i + 0.5) / drips);
      const dw = w * 0.07;
      g.moveTo(dx - dw, y - h * 0.2)
        .lineTo(dx + dw, y - h * 0.2)
        .quadraticCurveTo(dx + dw * 0.3, y + len * (0.6 + 0.4 * ((i * 37) % 5) / 5), dx, y + len)
        .quadraticCurveTo(dx - dw * 0.3, y + len * 0.5, dx - dw, y - h * 0.2)
        .fill(color);
    }
    return h;
  };
  const drawBacon = (g, x, y, w, d) => {
    const bw = w * 1.08;
    const th = Math.max(2, w * 0.045);
    const color = cookColor(PALETTE.bacon, d);
    for (let s = 0; s < 2; s++) {
      const yy = y - th * (0.6 + s * 1.1);
      g.moveTo(x - bw / 2, yy);
      for (let i = 1; i <= 16; i++) {
        const px = x - bw / 2 + (bw * i) / 16;
        g.lineTo(px, yy + Math.sin(i * 1.3 + s * 2) * w * 0.02);
      }
      g.stroke({ width: th, color, cap: "round" });
    }
    return th * 2.4;
  };

  // 1つの食材を描く（フライパンの上で使う）
  const drawIngredient = (g, key, x, y, w, d) => {
    if (key === "bun") {
      const hb = drawBunBottom(g, x, y, w, d);
      drawBunTop(g, x, y - hb - w * 0.04, w, d);
    } else if (key === "patty") drawPatty(g, x, y, w, d);
    else if (key === "cheese") drawCheese(g, x, y - w * 0.05, w, d);
    else if (key === "bacon") drawBacon(g, x, y, w, d);
  };

  // ---- フタとフライパン ----
  const drawPan = (g, w) => {
    g.roundRect(w * 0.46, -w * 0.035, w * 0.42, w * 0.07, w * 0.03).fill(0x2a2a2e); // 取っ手
    g.ellipse(0, 0, w * 0.5, w * 0.2).fill(C.panRim);
    g.ellipse(0, 0, w * 0.45, w * 0.16).fill(C.pan);
  };
  const drawLid = (g, w) => {
    const h = w * 0.42;
    g.moveTo(-w * 0.48, 0).bezierCurveTo(-w * 0.48, -h * 1.3, w * 0.48, -h * 1.3, w * 0.48, 0).closePath().fill(C.lid);
    g.moveTo(-w * 0.32, -h * 0.55).bezierCurveTo(-w * 0.2, -h * 0.9, w * 0.05, -h * 0.97, w * 0.12, -h * 0.96)
      .stroke({ width: w * 0.03, color: 0xffffff, alpha: 0.5, cap: "round" });
    g.roundRect(-w * 0.5, -w * 0.02, w, w * 0.04, w * 0.02).fill(0x9aa0ab);
    g.roundRect(-w * 0.08, -h * 1.05, w * 0.16, w * 0.07, w * 0.03).fill(0x3a3a40); // つまみ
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

  // ---- キッチン画面 ----
  // 戻り値: フライパンごとの、押せる部品
  const showKitchen = (round) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const n = round.items.length;
    const slot = Math.min(260, (W - 40) / n);
    const pw = slot * 0.78; // フライパンの幅
    const panY = H * 0.58;

    // コンロ台
    const stove = new PIXI.Graphics();
    stove.roundRect(W / 2 - (slot * n) / 2 - 10, panY - pw * 0.55, slot * n + 20, pw * 1.05, 24).fill(C.stove);
    root.addChild(stove);

    const header = text(`Lv.${round.level.id} ${round.level.name}`, 18, C.sub, { anchor: [0.5, 0] });
    header.position.set(W / 2, 18);
    const big = text("", Math.min(96, H * 0.12), C.text, { bold: true, anchor: [0.5, 0.5], mono: true });
    big.position.set(W / 2, H * 0.2);
    const msg = text("", 18, C.sub, { anchor: [0.5, 0.5], align: "center" });
    msg.position.set(W / 2, H * 0.2 + Math.min(96, H * 0.12) * 0.75);
    root.addChild(header, big, msg);

    const pans = round.items.map((it, i) => {
      const x = W / 2 - (slot * n) / 2 + slot * (i + 0.5);
      const box = new PIXI.Container();
      box.position.set(x - pw * 0.1, panY); // 取っ手のぶん左へ
      const pan = new PIXI.Graphics();
      drawPan(pan, pw);
      const food = new PIXI.Graphics();
      drawIngredient(food, it.key, 0, pw * 0.06, pw * 0.5, -1);
      const steam = new PIXI.Graphics();
      const lid = new PIXI.Graphics();
      drawLid(lid, pw);
      const label = text(`${it.name}  ${Clock.fmtTarget(it.target)}`, Math.max(14, pw * 0.11), C.text, { bold: true, anchor: [0.5, 0] });
      label.y = pw * 0.3;
      const key = text(`[${CONFIG.KEYS[i].toUpperCase()}] で取り出す`, Math.max(11, pw * 0.07), C.sub, { anchor: [0.5, 0] });
      key.y = label.y + label.height + 4;
      const result = text("", Math.max(13, pw * 0.09), C.text, { bold: true, anchor: [0.5, 1], align: "center" });
      result.y = -pw * 0.62;
      box.addChild(pan, food, steam, lid, label, key, result);
      box.eventMode = "static";
      box.cursor = "pointer";
      box.hitArea = new PIXI.Rectangle(-pw * 0.55, -pw * 0.75, pw * 1.3, pw * 1.3);
      root.addChild(box);
      return { box, food, steam, lid, result, item: it, revealed: false, w: pw };
    });

    K = { round, big, msg, pans };
    return pans.map((p) => p.box);
  };

  // 毎フレーム呼ぶ
  const updateKitchen = (round, now) => {
    if (!K || K.round !== round) return;
    const phase = Clock.phase(round, now);
    const el = Clock.elapsed(round, now);

    // 上の大きな表示
    if (phase === "countdown") {
      K.big.text = String(Math.ceil(-el / 1000));
      K.msg.text = "フタを閉めたら焼き始め。それぞれの時間を数えよう";
    } else if (phase === "cooking") {
      if (el < CONFIG.SHOW_ELAPSED_MS) {
        K.big.text = (el / 1000).toFixed(2);
        K.msg.text = "焼き始め！";
      } else {
        K.big.text = "?.??";
        K.msg.text = "ここからは頭の中で数えて！";
      }
    } else {
      K.big.text = "完成！";
      K.msg.text = "盛りつけ中…";
    }

    for (const p of K.pans) {
      const it = p.item;
      const w = p.w;
      // フタの位置: 焼く前は上に浮いている → 焼き始めで閉まる → 取り出すと上がる
      let lift;
      if (phase === "countdown") lift = 1;
      else if (it.removedAt === null) lift = Math.max(0, 1 - el / 200);
      else lift = Math.min(1, (now - it.removedAt) / 250);
      p.lid.y = -lift * w * 0.55;
      p.lid.alpha = it.removedAt !== null ? 1 - lift : 1;

      // 湯気（焼いている間だけ。焼き加減のヒントにならないよう、どの食材も同じ動き）
      p.steam.clear();
      if (phase !== "countdown" && it.removedAt === null) {
        for (let k = 0; k < 5; k++) {
          const t = (now / 1500 + k / 5 + it.index * 0.37) % 1;
          p.steam.circle(Math.sin(t * 6 + k) * w * 0.05 + (k - 2) * w * 0.06, -w * 0.5 - t * w * 0.45, w * (0.015 + t * 0.03))
            .fill({ color: 0xffffff, alpha: Math.sin(t * Math.PI) * 0.18 });
        }
      }

      // 取り出したら焼き加減を描き直して、ズレを表示
      if (it.removedAt !== null && !p.revealed) {
        p.revealed = true;
        p.food.clear();
        drawIngredient(p.food, it.key, 0, w * 0.06, w * 0.5, Clock.doneness(it.error));
        const v = Clock.verdict(it.error);
        p.result.text = `${it.auto ? "取り出し忘れ！" : v.text}\n${Clock.fmtSigned(it.error)}`;
        p.result.style.fill = VERDICT_COLOR[v.type];
      }
    }
  };

  return { init, showPlaceholder, showKitchen, updateKitchen };
})();
