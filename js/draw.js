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
    wagyu: { raw: 0xd4505c, ok: 0x7a3c24, burnt: 0x1c120e },
    egg: { raw: 0xd9dfe2, ok: 0xfffdf4, burnt: 0x9a6a34 }, // 白身（生は透きとおった灰色）
    yolk: { raw: 0xffa600, ok: 0xffc23a, burnt: 0xc48a2a },
    pineapple: { raw: 0xfff07a, ok: 0xf2b43c, burnt: 0x5a3a14 },
  };
  const VERDICT_COLOR = { perfect: C.perfect, early: C.early, late: C.late };

  const text = (str, size, color = C.text, opts = {}) => {
    const t = new PIXI.Text({
      text: str,
      style: {
        fontFamily: opts.mono ? CONFIG.FONT_MONO : opts.pop ? CONFIG.FONT_POP : CONFIG.FONT,
        fontSize: size,
        fill: color,
        fontWeight: opts.bold ? "700" : "400",
        align: opts.align || "left",
        wordWrap: !!opts.wrap,
        wordWrapWidth: opts.wrap || 0,
        breakWords: true,
        lineHeight: opts.lineHeight,
        letterSpacing: opts.letterSpacing || 0,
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
        .fill({ color: opts.primary ? C.mustard : 0x3a1d19, alpha: hover ? 1 : 0.94 })
        .stroke({ width: opts.extra ? 3 : 2, color: opts.primary ? 0xffe08a : opts.extra ? C.ketchup : 0x6a3a30 });
    };
    paint(false);
    const t = text(label, opts.size || 20, opts.primary ? 0x3a1408 : C.text, { bold: true, anchor: [0.5, 0.5] });
    if (opts.sub) {
      t.y = -h * 0.3;
      const s = text(opts.sub, opts.subSize || 13, opts.primary ? 0x5a2a10 : C.sub, { anchor: [0.5, 0.5], align: "center", wrap: w - 20, lineHeight: 18 });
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

  // ---- スペシャルバーガーの具材 ----
  // 和牛パティ：ふつうのパティより厚く、白いサシ（脂）が入っている。焼けるほどサシは溶けて見えなくなる
  const drawWagyu = (g, x, y, w, d) => {
    const pw = w * 1.04;
    const h = w * 0.21;
    g.roundRect(x - pw / 2, y - h, pw, h, h * 0.4).fill(cookColor(PALETTE.wagyu, d));
    const marble = Math.max(0, 0.6 - Math.max(0, d + 0.4) * 0.5);
    const specks = [[-0.38, 0.3], [-0.22, 0.65], [-0.05, 0.4], [0.12, 0.7], [0.27, 0.35], [0.4, 0.6], [-0.3, 0.5], [0.05, 0.22]];
    for (const [sx, sy] of specks) g.ellipse(x + sx * pw, y - sy * h, w * 0.045, w * 0.012).fill({ color: 0xfff1ea, alpha: marble });
    if (d > -0.5) {
      for (let i = -2; i <= 2; i++) {
        const gx = x + i * pw * 0.17;
        g.moveTo(gx - w * 0.04, y - h * 0.15).lineTo(gx + w * 0.04, y - h * 0.85).stroke({ width: Math.max(1, w * 0.014), color: 0x000000, alpha: 0.35 });
      }
    }
    return h;
  };
  // 目玉焼き：平たい白身と、まるい黄身
  const drawEgg = (g, x, y, w, d) => {
    const h = w * 0.07;
    g.ellipse(x, y - h / 2, w * 0.54, h * 0.6).fill(cookColor(PALETTE.egg, d));
    if (d > 0.3) g.ellipse(x, y - h / 2, w * 0.54, h * 0.6).stroke({ width: Math.max(1, w * 0.02), color: 0x7a4a1c, alpha: Math.min(1, d) });
    g.ellipse(x - w * 0.06, y - h * 0.9, w * 0.15, w * 0.07).fill(cookColor(PALETTE.yolk, d));
    g.ellipse(x - w * 0.1, y - h * 1.2, w * 0.04, w * 0.015).fill({ color: 0xffffff, alpha: d < 0.5 ? 0.6 : 0.2 }); // つや
    return h + w * 0.05;
  };
  // 焼きパイナップル：輪切り。焼けると網の焼き目がつく
  const drawPineapple = (g, x, y, w, d) => {
    const pw = w * 0.92;
    const h = w * 0.07;
    g.roundRect(x - pw / 2, y - h, pw, h, h * 0.4).fill(cookColor(PALETTE.pineapple, d));
    g.rect(x - pw * 0.12, y - h, pw * 0.24, h).fill({ color: 0xfff6c8, alpha: 0.5 }); // 芯の部分
    if (d > -0.5) {
      for (let i = -3; i <= 3; i++) {
        const gx = x + i * pw * 0.13;
        g.moveTo(gx - w * 0.025, y - h * 0.1).lineTo(gx + w * 0.025, y - h * 0.9).stroke({ width: Math.max(1, w * 0.012), color: 0x5a2a08, alpha: 0.45 });
      }
    }
    return h;
  };

  // 具材を、ハンバーガーの下から上への順で描く（バンズは別）
  const FILLINGS = ["patty", "wagyu", "cheese", "egg", "pineapple", "bacon"];
  const drawFilling = (g, key, x, y, w, d) => {
    if (key === "patty") return drawPatty(g, x, y, w, d);
    if (key === "wagyu") return drawWagyu(g, x, y, w, d);
    if (key === "cheese") return drawCheese(g, x, y, w, d);
    if (key === "egg") return drawEgg(g, x, y, w, d);
    if (key === "pineapple") return drawPineapple(g, x, y, w, d);
    if (key === "bacon") return drawBacon(g, x, y, w, d);
    return 0;
  };

  // 1つの食材を描く（フライパンの上で使う）
  const drawIngredient = (g, key, x, y, w, d) => {
    if (key === "bun") {
      const hb = drawBunBottom(g, x, y, w, d);
      drawBunTop(g, x, y - hb - w * 0.04, w, d);
    } else if (key === "cheese") drawCheese(g, x, y - w * 0.05, w, d);
    else drawFilling(g, key, x, y, w, d);
  };

  // ハンバーガーを積み上げて描く（結果画面）。items は summary の items
  // (x, y) はトレーの上面の中心。トレーは y から下へ幅の約0.11倍の厚み
  const drawBurger = (g, x, y, w, items) => {
    const get = (key) => items.find((it) => it.key === key);
    // ハンバーガー屋さんの赤いトレーと、チェック柄の敷き紙
    g.roundRect(x - w * 0.95, y - w * 0.02, w * 1.9, w * 0.13, w * 0.05).fill(C.tray);
    g.roundRect(x - w * 0.95, y - w * 0.02, w * 1.9, w * 0.035, w * 0.02).fill({ color: 0xffffff, alpha: 0.2 });
    g.rect(x - w * 0.62, y - w * 0.05, w * 1.24, w * 0.06).fill(C.paper);
    for (let i = -5; i <= 5; i++) g.rect(x + i * w * 0.11 - w * 0.02, y - w * 0.05, w * 0.04, w * 0.06).fill({ color: C.ketchup, alpha: 0.3 });
    let top = y - w * 0.04;
    const bun = get("bun");
    if (bun) top -= drawBunBottom(g, x, top, w, Clock.doneness(bun.error));
    for (const key of FILLINGS) {
      const it = get(key);
      if (it) top -= drawFilling(g, key, x, top, w, Clock.doneness(it.error));
    }
    if (bun) drawBunTop(g, x, top - w * 0.01, w, Clock.doneness(bun.error));
  };

  // ---- フライパン ----
  const drawPan = (g, w) => {
    g.roundRect(w * 0.46, -w * 0.035, w * 0.42, w * 0.07, w * 0.03).fill(0x2a2a2e); // 取っ手
    g.ellipse(0, 0, w * 0.5, w * 0.2).fill(C.panRim);
    g.ellipse(0, 0, w * 0.45, w * 0.16).fill(C.pan);
  };

  // ---- お店の背景（タイルの壁・日よけ・看板・カウンター） ----
  const awningH = (H) => Math.max(30, Math.min(52, H * 0.06));
  // opts.sign: 看板の大きさ（"big" はタイトル画面、"small" はほかの画面）
  // opts.counterTop: カウンターの上端の y（書かなければカウンターは描かない）
  // 戻り値: 看板（なければ日よけ）の下端の y
  const drawShop = (root, W, H, opts = {}) => {
    // タイルの壁（レンガ積みのように、段ごとに半分ずらす）。
    // タイルは数が多いので、頂点の少ない四角で、ほかとは別の Graphics に描く（1つに詰めこむと描ききれなくなる）
    const wall = new PIXI.Graphics();
    wall.rect(0, 0, W, H).fill(C.bg);
    const tw = 46;
    const th = 23;
    const wallBottom = opts.counterTop !== undefined ? opts.counterTop : H;
    for (let r = 0; r * th < wallBottom; r++) {
      for (let x = r % 2 ? -tw / 2 : 0; x < W; x += tw) wall.rect(x + 1.5, r * th + 1.5, tw - 3, th - 3);
    }
    wall.fill(C.tile);
    root.addChild(wall);
    const g = new PIXI.Graphics();
    // 木のカウンター
    if (opts.counterTop !== undefined) {
      const ct = opts.counterTop;
      g.rect(0, ct, W, H - ct).fill(C.wood);
      for (let x = 30; x < W; x += 60) g.rect(x, ct + 12, 2, H - ct - 12).fill({ color: 0x000000, alpha: 0.15 }); // 板の継ぎ目
      g.rect(0, ct, W, 10).fill(C.woodTop);
      g.rect(0, ct + 10, W, 3).fill({ color: 0x000000, alpha: 0.25 });
    }
    // 日よけ（赤とクリームのストライプ。下のふちは波形）
    const ah = awningH(H);
    const sw = Math.max(36, Math.min(60, W / 14));
    g.rect(0, ah, W, 10).fill({ color: 0x000000, alpha: 0.25 }); // 日よけの影
    for (let i = 0; i * sw < W; i++) {
      const col = i % 2 ? C.cream : C.ketchup;
      g.rect(i * sw, 0, sw, ah).fill(col);
      g.ellipse(i * sw + sw / 2, ah, sw / 2, ah * 0.28).fill(col);
    }
    root.addChild(g);
    if (!opts.sign) return ah * 1.28;

    // 看板（クリームの板に赤い字。日よけにかけてつるす）
    const big = opts.sign === "big";
    const name = text(CONFIG.SHOP_NAME, big ? (W < 720 ? 30 : 46) : 18, C.ketchup, { pop: true, anchor: [0.5, 0] });
    const sub = text(CONFIG.SHOP_SUB, big ? 13 : 10, C.ink, { bold: true, anchor: [0.5, 0], letterSpacing: big ? 6 : 4 });
    const padX = big ? 28 : 16;
    const padY = big ? 12 : 6;
    const bw = Math.max(name.width, sub.width) + padX * 2;
    const bh = sub.height + name.height + padY * 2;
    const top = ah * 0.45;
    const board = new PIXI.Graphics();
    board.roundRect(W / 2 - bw / 2 + 4, top + 5, bw, bh, 12).fill({ color: 0x000000, alpha: 0.3 });
    board.roundRect(W / 2 - bw / 2, top, bw, bh, 12).fill(C.cream).stroke({ width: big ? 5 : 3, color: C.ketchup });
    board.roundRect(W / 2 - bw / 2 + 6, top + 6, bw - 12, bh - 12, 8).stroke({ width: 1.5, color: C.mustard });
    sub.position.set(W / 2, top + padY);
    name.position.set(W / 2, sub.y + sub.height);
    root.addChild(board, sub, name);
    return top + bh;
  };

  // 注文番号（ラウンドごとに1つ。描き直しても同じ番号を使う）
  let orderCount = 0;
  const orderNos = new WeakMap();
  const orderNo = (round) => {
    if (!orderNos.has(round)) orderNos.set(round, ++orderCount);
    return `#${String(orderNos.get(round)).padStart(3, "0")}`;
  };

  // 点線（紙の上の区切り）
  const dashLine = (g, x1, x2, y) => {
    for (let x = x1; x < x2; x += 10) g.moveTo(x, y).lineTo(Math.min(x + 6, x2), y);
    g.stroke({ width: 1.5, color: C.ink, alpha: 0.4 });
  };

  // 注文票（キッチンのレールに留めた紙）。(x, y) は左上、w は幅
  const drawTicket = (root, x, y, w, round) => {
    const c = new PIXI.Container();
    const g = new PIXI.Graphics();
    c.addChild(g);
    let cy = 14;
    const head = text(`ご注文 ${orderNo(round)}`, 12, C.ink, { mono: true });
    head.position.set(14, cy);
    cy += head.height + 2;
    const menu = text(round.level.menu, 17, C.ketchup, { bold: true, wrap: w - 28 });
    menu.position.set(14, cy);
    cy += menu.height + 6;
    c.addChild(head, menu);
    const dashes = [cy];
    cy += 8;
    for (const it of round.items) {
      const name = text(it.name, 14, C.ink, { bold: true });
      const sec = text(Clock.fmtTarget(it.target), 14, C.ink, { bold: true, anchor: [1, 0] });
      name.position.set(14, cy);
      sec.position.set(w - 14, cy);
      c.addChild(name, sec);
      cy += name.height + 3;
    }
    dashes.push(cy + 3);
    cy += 10;
    const lv = text(`Lv.${round.level.id} ${round.level.name}`, 11, C.ink);
    lv.alpha = 0.7;
    lv.position.set(14, cy);
    c.addChild(lv);
    cy += lv.height + 12;
    g.rect(4, 5, w, cy).fill({ color: 0x000000, alpha: 0.3 }); // 影
    g.rect(0, 0, w, cy).fill(C.paper);
    for (const dy of dashes) dashLine(g, 14, w - 14, dy);
    g.roundRect(w / 2 - 18, -6, 36, 14, 3).fill(0x8a8f99); // 留め具
    c.position.set(x, y);
    c.rotation = -0.03;
    root.addChild(c);
    return y + cy;
  };

  // 1行だけの注文票（狭い画面用）。(cx, y) は上の中心
  const drawTicketStrip = (root, cx, y, round) => {
    const t = text(`ご注文 ${orderNo(round)}　${round.level.menu}（Lv.${round.level.id}）`, 13, C.ink, { bold: true, anchor: [0.5, 0] });
    const g = new PIXI.Graphics();
    g.rect(cx - t.width / 2 - 12, y, t.width + 24, t.height + 8).fill(C.paper);
    t.position.set(cx, y + 4);
    root.addChild(g, t);
    return y + t.height + 8;
  };

  // レシート（結果画面）。(cx, top) は上の中心、w は幅。戻り値は下端の y
  // zukanNew: 図鑑に新しくのったときの星の数（のらなければ null）
  const drawReceipt = (root, cx, top, w, round, sum, best, isNewBest, zukanNew) => {
    const c = new PIXI.Container();
    const g = new PIXI.Graphics();
    c.addChild(g);
    let y = 16;
    const dashes = [];
    const add = (t, gap) => {
      t.anchor.set(0.5, 0);
      t.position.set(0, y);
      c.addChild(t);
      y += t.height + gap;
    };
    const narrow = w < 260;
    add(text(CONFIG.SHOP_NAME, narrow ? 14 : 16, C.ink, { pop: true }), 2);
    add(text(`ご注文 ${orderNo(round)}　${round.level.menu}`, 12, C.ink, { align: "center", wrap: w - 28 }), 6);
    dashes.push(y);
    y += 10;
    add(text("称号", 11, C.ink), 0);
    add(text(sum.rank.title, narrow ? 22 : 30, C.ketchup, { pop: true, align: "center", wrap: w - 20 }), 4);
    add(text(`平均 ${Math.round(sum.avg)} 点`, narrow ? 17 : 20, C.ink, { bold: true }), 2);
    add(text(isNewBest ? "ベスト更新！" : `ベスト ${best} 点`, 13, isNewBest ? C.ketchup : C.ink, { bold: isNewBest }), 6);
    add(text(sum.rank.comment, 12, C.ink, { align: "center", wrap: w - 28 }), 6);
    if (zukanNew) add(text(`図鑑に登録！ ${zukanName(round.level, zukanNew)}`, 13, C.ketchup, { bold: true, align: "center", wrap: w - 24 }), 6);
    dashes.push(y);
    y += 10;
    add(text(narrow ? "またのご来店を！" : "ありがとうございました\nまたのご来店をお待ちしております", 11, C.ink, { align: "center", wrap: w - 20, lineHeight: 16 }), 12);
    // 紙（下のふちはギザギザに切り取った形）
    const h = y;
    const paper = (dx, dy) => {
      g.moveTo(-w / 2 + dx, dy).lineTo(w / 2 + dx, dy).lineTo(w / 2 + dx, h + dy);
      for (let i = 0, x = w / 2; x > -w / 2; i++, x -= 8) g.lineTo(Math.max(-w / 2, x - 8) + dx, h + dy + (i % 2 ? 0 : 6));
      g.closePath();
    };
    paper(4, 5);
    g.fill({ color: 0x000000, alpha: 0.3 });
    paper(0, 0);
    g.fill(C.paper);
    for (const dy of dashes) dashLine(g, -w / 2 + 14, w / 2 - 14, dy);
    c.position.set(cx, top);
    root.addChild(c);
    return top + h + 8;
  };

  // お客さんの感想（顔と吹き出し）。(x, y) は左上、w は全体の幅。戻り値は下端の y
  const drawReview = (root, x, y, w, review) => {
    const r = 24; // 顔の半径
    const fx = x + r + 4;
    const fy = y + r + 8;
    const g = new PIXI.Graphics();
    // 服と顔
    g.roundRect(fx - r * 1.15, fy + r * 0.75, r * 2.3, r * 1.0, r * 0.5).fill(C.shirt);
    g.circle(fx, fy, r).fill(C.skin);
    // 髪（上半分と前髪）
    g.moveTo(fx - r * 1.03, fy - r * 0.05).arc(fx, fy, r * 1.05, Math.PI * 1.03, Math.PI * 1.97)
      .quadraticCurveTo(fx + r * 0.2, fy - r * 0.2, fx - r * 0.2, fy - r * 0.55)
      .quadraticCurveTo(fx - r * 0.6, fy - r * 0.2, fx - r * 1.03, fy - r * 0.05).fill(C.hair);
    // 目と口（星の数で表情が変わる）
    g.circle(fx - r * 0.35, fy + r * 0.1, r * 0.1).fill(C.ink);
    g.circle(fx + r * 0.35, fy + r * 0.1, r * 0.1).fill(C.ink);
    const my = fy + r * 0.45;
    const curve = review.stars >= 4 ? r * 0.3 : review.stars === 3 ? 0 : -r * 0.25;
    g.moveTo(fx - r * 0.3, my).quadraticCurveTo(fx, my + curve, fx + r * 0.3, my).stroke({ width: 2.5, color: C.ink, cap: "round" });
    if (review.stars >= 4) {
      g.circle(fx - r * 0.6, fy + r * 0.35, r * 0.14).fill({ color: C.ketchup, alpha: 0.3 });
      g.circle(fx + r * 0.6, fy + r * 0.35, r * 0.14).fill({ color: C.ketchup, alpha: 0.3 });
    }
    root.addChild(g);

    // 吹き出し（星と感想）
    const bx = x + r * 2 + 18;
    const bw = w - (bx - x);
    const stars = text("★".repeat(review.stars) + "☆".repeat(5 - review.stars), 16, C.star, { bold: true });
    const say = text(review.text, 14, C.ink, { wrap: bw - 24, lineHeight: 20 });
    const bh = 10 + stars.height + 2 + say.height + 10;
    const bubble = new PIXI.Graphics();
    bubble.roundRect(bx, y, bw, bh, 12).fill(C.paper);
    bubble.moveTo(bx, fy - 7).lineTo(bx - 10, fy).lineTo(bx, fy + 7).fill(C.paper); // しっぽ
    stars.position.set(bx + 12, y + 10);
    say.position.set(bx + 12, stars.y + stars.height + 2);
    root.addChild(bubble, stars, say);
    return Math.max(y + bh, fy + r * 1.75) + 8;
  };

  // ---- タイトル画面 ----
  // 戻り値: レベルごとのボタン
  const showTitle = (best) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const compact = W < 720;

    // お店の外観（日よけと看板）。看板の文字がタイトル
    const signBottom = drawShop(root, W, H, { sign: "big" });
    // 遊び方を、起こる順に3つの手順で書く（左そろえのまとまりを画面の中央に置く）
    const lead = text(
      [
        "1．食材がフライパンに入った瞬間から、数え始める",
        `2．タイマーは${CONFIG.SHOW_ELAPSED_MS / 1000}秒で消える。あとは頭の中で数えつづける`,
        `3．目標の時間がたったと思ったら、キー（${CONFIG.KEYS.join("・").toUpperCase()}）かクリックで取り出す`,
      ].join("\n"),
      compact ? 14 : 17, C.sub, { anchor: [0.5, 0], align: "left", wrap: W * 0.9, lineHeight: compact ? 22 : 28 },
    );
    lead.position.set(W / 2, signBottom + 18);
    root.addChild(lead);

    // トレーにのったハンバーガーの飾り
    const deco = new PIXI.Graphics();
    const dw = compact ? 80 : 100;
    drawBurger(deco, W / 2, lead.y + lead.height + dw * 1.0, dw, [
      { key: "bun", error: 0 }, { key: "patty", error: 0 }, { key: "cheese", error: 0 },
    ]);
    root.addChild(deco);

    // 5つのレベルを1列に並べる。スマホほど狭いときだけ2列にする
    const cols = W < 640 ? 2 : CONFIG.LEVELS.length;
    const bw = Math.min(220, (W - 40 - (cols - 1) * 16) / cols);
    const bh = 112;
    const top = lead.y + lead.height + dw * 1.25;
    const buttons = CONFIG.LEVELS.map((lv, i) => {
      const b = best[lv.id];
      // ボタンが細いときは、ひとこと（note）を省いて文字も小さくする
      const slim = bw < 170;
      const sub = [lv.menu, ...(slim ? [] : [lv.note]), b !== undefined ? `ベスト ${b}点` : "未挑戦"].join("\n");
      const btn = button(`Lv.${lv.id} ${lv.name}`, bw, bh, {
        sub, primary: lv.id === 3, extra: lv.extra, size: bw < 125 ? 14 : slim ? 16 : 20, subSize: slim ? 12 : 13,
      });
      const col = i % cols;
      const row = Math.floor(i / cols);
      // 最後の段は、ボタンの数に合わせて中央にそろえる
      const inRow = Math.min(cols, CONFIG.LEVELS.length - row * cols);
      const totalW = inRow * bw + (inRow - 1) * 16;
      btn.position.set(W / 2 - totalW / 2 + bw / 2 + col * (bw + 16), top + bh / 2 + row * (bh + 16));
      root.addChild(btn);
      return btn;
    });

    // ボタンの段のすぐ下に、図鑑のボタンと操作の案内を置く（画面の下端に固定すると、ボタンと重なることがある）
    const rows = Math.ceil(CONFIG.LEVELS.length / cols);
    const rowsBottom = top + rows * bh + (rows - 1) * 16;
    const zukan = button("ハンバーガー図鑑 [Z]", 230, 44, { size: 16 });
    zukan.position.set(W / 2, rowsBottom + 16 + 22);
    const hint = text(`キーボードの 1〜${CONFIG.LEVELS.length} でもレベルを選べます`, 13, C.sub, { anchor: [0.5, 0] });
    hint.position.set(W / 2, zukan.y + 22 + 10);
    root.addChild(zukan, hint);
    return { levels: buttons, zukan };
  };

  // ---- キッチン画面 ----
  // 戻り値: フライパンごとの、押せる部品
  const showKitchen = (round) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const n = round.items.length;
    const slot = Math.min(260, (W - 40) / n);
    const pw = slot * 0.78; // フライパンの幅
    // お店の背景はカウンターの高さが決まってから描くので、入れ物だけ先に一番下に置く
    const shop = new PIXI.Container();
    root.addChild(shop);
    const big = text("", Math.min(96, H * 0.12), C.text, { bold: true, anchor: [0.5, 0.5], mono: true });
    big.position.set(W / 2, H * 0.2);
    const msg = text("", 18, C.sub, { anchor: [0.5, 0.5], align: "center", wrap: W - 32 });
    msg.position.set(W / 2, H * 0.2 + Math.min(96, H * 0.12) * 0.75);

    // フライパンの高さ。下にお皿を置くので上寄りにするが、
    // 上で待っている食材（フライパンから幅の約0.7倍の高さまで）が説明文（2行ぶん）にかからないようにする
    const panY = Math.max(H * 0.5, msg.y + 30 + pw * 0.72);

    // コンロ台
    const stove = new PIXI.Graphics();
    stove.roundRect(W / 2 - (slot * n) / 2 - 10, panY - pw * 0.55, slot * n + 20, pw * 1.05, 24).fill(C.stove);
    root.addChild(stove, big, msg);

    const pans = round.items.map((it, i) => {
      const x = W / 2 - (slot * n) / 2 + slot * (i + 0.5);
      const box = new PIXI.Container();
      box.position.set(x - pw * 0.1, panY); // 取っ手のぶん左へ
      const pan = new PIXI.Graphics();
      drawPan(pan, pw);
      // コンロの火（フライパンの下。数えている間だけ燃える）
      const fire = new PIXI.Graphics();
      const food = new PIXI.Graphics();
      drawIngredient(food, it.key, 0, pw * 0.06, pw * 0.5, -1);
      const steam = new PIXI.Graphics();
      // フライパンのまわりの枠。いま数えている食材だけ光らせる（状態は updateKitchen で切りかえる）
      const frame = new PIXI.Graphics();
      // 数え始めた瞬間に広がる輪と「数え始め！」の文字
      const ring = new PIXI.Graphics();
      const burst = text("数え始め！", Math.max(15, pw * 0.13), C.accent, { bold: true, anchor: [0.5, 0.5] });
      burst.y = -pw * 0.45;
      burst.alpha = 0;

      // フライパンの下：食材名と目標時間 → 押すキー → いまやること
      const label = text(`${it.name}  ${Clock.fmtTarget(it.target)}`, Math.max(14, pw * 0.11), C.text, { bold: true, anchor: [0.5, 0] });
      label.y = pw * 0.36;
      const kc = Math.max(26, pw * 0.17); // キーの大きさ
      const cap = new PIXI.Container();
      const capBg = new PIXI.Graphics();
      const capText = text(CONFIG.KEYS[i].toUpperCase(), kc * 0.55, C.text, { bold: true, anchor: [0.5, 0.5], mono: true });
      cap.addChild(capBg, capText);
      cap.y = label.y + label.height + 6 + kc / 2;
      const status = text("", Math.max(12, pw * 0.075), C.sub, { anchor: [0.5, 0], align: "center", wrap: pw * 1.25 });
      status.y = cap.y + kc / 2 + 6;
      // 取り出したあとの判定（「少し遅い」とズレ）。上の説明文とぶつからないよう、キーの下の status と入れかえて出す
      const result = text("", Math.max(13, pw * 0.09), C.text, { bold: true, anchor: [0.5, 0], align: "center", wrap: pw * 1.3, lineHeight: Math.max(13, pw * 0.09) * 1.25 });
      result.y = status.y;
      const parts = [frame, ring, fire, pan, food, steam, label, cap, status, result];
      // 判定は2行になるので、その高さをとっておく
      const bottom = status.y + Math.max(status.style.fontSize * 1.4, result.style.lineHeight * 2);
      box.addChild(...parts, burst);
      box.eventMode = "static";
      box.cursor = "pointer";
      box.hitArea = new PIXI.Rectangle(-pw * 0.6, -pw * 0.75, pw * 1.4, bottom + pw * 0.75);
      root.addChild(box);
      return { box, food, fire, steam, frame, ring, burst, capBg, capText, kc, status, result, bottom, item: it, state: null, revealed: false, plated: false, w: pw };
    });

    // トレー：取り出した食材がここに飛んできて、ハンバーガーに積み上がる
    const plateW = Math.min(140, H * 0.14, W * 0.3);
    const labelsBottom = panY + Math.max(...pans.map((p) => p.bottom));
    const plateY = Math.min(H - plateW * 0.2, labelsBottom + plateW * 0.95 + 8);
    const plate = new PIXI.Graphics();
    drawBurger(plate, W / 2, plateY, plateW, []);
    // できあがりで少し手前にせり出すので、トレーの中心を基準に拡大できるようにする
    plate.pivot.set(W / 2, plateY);
    plate.position.set(W / 2, plateY);
    root.addChild(plate);

    // お店の背景（トレーがのるカウンターつき）と注文票
    const signBottom = drawShop(shop, W, H, { sign: "small", counterTop: plateY - plateW * 0.12 });
    const ticketW = 190;
    // 注文票は、広い画面では左上のレールに留める。狭い画面では看板の下に1行で出す
    if (W >= 1000) drawTicket(shop, 24, awningH(H) + 26, ticketW, round);
    else drawTicketStrip(shop, W / 2, signBottom + 4, round);
    // 飛んでいる食材がお皿や文字の上を通るように、フライパンより手前に描く
    const flying = new PIXI.Container();
    root.addChild(flying);

    K = { round, big, msg, pans, plate, plateX: W / 2, plateY, plateW, flying };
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
      K.msg.text = round.level.extra
        ? "食材がフライパンに入った瞬間から数え始め。入る時刻はばらばら！\n目標の時間がたったと思ったら、そのキーを押して取り出す"
        : "食材がフライパンに入った瞬間から数え始め\n目標の時間がたったと思ったら、そのキーを押して取り出す";
    } else if (phase === "cooking") {
      const waiting = round.items.some((it) => it.removedAt === null && Clock.itemElapsed(round, it, now) < 0);
      if (el < CONFIG.SHOW_ELAPSED_MS) {
        K.big.text = (el / 1000).toFixed(2);
        K.msg.text = "数え始め！";
      } else {
        K.big.text = "?.??";
        K.msg.text = waiting
          ? "光っているフライパンは数え中。まだのものは、入る瞬間を見のがさないで！"
          : "タイマーは消えました。頭の中で数えて、時間がたったと思ったらキーを押す！";
      }
    } else {
      // できあがり：お店の呼び出し
      if (!K.called) {
        K.called = true;
        K.big.style.fontFamily = CONFIG.FONT_POP;
        K.big.style.fill = C.mustard;
        K.big.style.fontSize = Math.min(64, app.screen.width / 9);
        K.big.text = "お待たせしました！";
        K.msg.text = `${round.level.menu}、できあがりです`;
        K.msg.style.fill = C.text;
      }
      // トレーが少し手前にせり出して、提供される
      const k = Math.min(1, (now - round.finishedAt) / 350);
      K.plate.scale.set(1 + 0.15 * Math.sin((Math.PI / 2) * k));
    }

    for (const p of K.pans) {
      const it = p.item;
      const w = p.w;
      // 食材の位置: 焼く前はフライパンの上で待っている → その食材の焼き始めでフライパンに落ちる
      // 落ちる動きは焼き始めの「前」に終える（着地した瞬間 = 焼き始めの合図と、見た目の時刻をそろえる）
      const ie = Clock.itemElapsed(round, it, now);
      if (!p.revealed) {
        const fall = Math.min(1, Math.max(0, 1 + ie / CONFIG.DROP_FALL_MS)); // 0: 上で待つ … 1: フライパンの中
        p.food.y = -(1 - fall * fall) * w * 0.45;
        p.food.alpha = fall > 0 ? 1 : 0.4;
      }

      // コンロの火: 数え始めた瞬間につき、取り出したら消える。
      // ゆらぎは周期のちがう波を重ねて不規則にする（一定のリズムだと、数えるヒントになってしまうため）
      p.fire.clear();
      p.fire.roundRect(-w * 0.38, w * 0.29, w * 0.76, w * 0.035, w * 0.015).fill(0x26262a); // バーナー
      const offFor = it.removedAt !== null ? now - it.removedAt : -1;
      const flame = ie < 0 ? 0 : offFor >= 0 ? Math.max(0, 1 - offFor / 300) : Math.min(1, ie / 150);
      if (flame > 0) {
        for (let k = 0; k < 7; k++) {
          const fx = -w * 0.33 + (w * 0.66 * k) / 6;
          const wob = Math.sin(now * 0.013 + k * 1.7) + Math.sin(now * 0.0211 + k * 2.9) * 0.7;
          const fh = w * (0.13 + 0.025 * wob) * flame;
          const hw = w * 0.04;
          const base = w * 0.3;
          p.fire.moveTo(fx - hw, base).quadraticCurveTo(fx - hw * 0.5, base - fh * 0.6, fx, base - fh)
            .quadraticCurveTo(fx + hw * 0.5, base - fh * 0.6, fx + hw, base).fill({ color: 0xff7a1f, alpha: 0.9 * flame });
          p.fire.moveTo(fx - hw * 0.5, base).quadraticCurveTo(fx - hw * 0.25, base - fh * 0.35, fx, base - fh * 0.55)
            .quadraticCurveTo(fx + hw * 0.25, base - fh * 0.35, fx + hw * 0.5, base).fill({ color: 0xffd45a, alpha: flame });
        }
      }

      // フライパンごとの状態: wait（まだ入っていない）→ count（数えている）→ done（取り出した）
      const state = it.removedAt !== null ? "done" : ie >= 0 ? "count" : "wait";
      if (state !== p.state) {
        p.state = state;
        const key = CONFIG.KEYS[it.index].toUpperCase();
        const frameColor = state === "count" ? C.accent : state === "done" ? VERDICT_COLOR[Clock.verdict(it.error).type] : 0xffffff;
        p.frame.clear().roundRect(-w * 0.58, -w * 0.32, w * 1.16, w * 0.66, w * 0.1)
          .stroke({ width: state === "count" ? 3 : 2, color: frameColor, alpha: state === "wait" ? 0.15 : 0.9 });
        if (state === "count") p.frame.fill({ color: C.accent, alpha: 0.08 });
        // キーの形。数えている間は、押すキーだとわかるように明るくする
        p.capBg.clear().roundRect(-p.kc / 2, -p.kc / 2, p.kc, p.kc, p.kc * 0.2)
          .fill(state === "count" ? C.accent : 0x2a2a2e)
          .stroke({ width: 2, color: state === "count" ? 0xffd08a : 0x55555e });
        p.capText.style.fill = state === "count" ? 0x2a1a0c : state === "done" ? C.sub : C.text;
        p.status.text = state === "wait" ? "まだ数えない"
          : state === "count" ? (w >= 170 ? `${Clock.fmtTarget(it.target)}たったと思ったら ${key} を押す` : `${Clock.fmtTarget(it.target)}たったら ${key}`)
          : "";
        p.status.style.fill = state === "count" ? C.text : C.sub;
      }

      // 数え始めた瞬間の合図（フライパンから輪が広がり、「数え始め！」が出て消える）
      const sinceStart = it.removedAt === null ? ie : -1;
      p.ring.clear();
      if (sinceStart >= 0 && sinceStart < 500) {
        const k = sinceStart / 500;
        p.ring.ellipse(0, 0, w * 0.5 * (1 + 0.35 * k), w * 0.2 * (1 + 0.35 * k))
          .stroke({ width: 4, color: C.accent, alpha: 1 - k });
      }
      if (sinceStart >= 0 && sinceStart < 1000) {
        p.burst.alpha = sinceStart < 600 ? 1 : 1 - (sinceStart - 600) / 400;
        p.burst.scale.set(0.6 + 0.4 * Math.min(1, sinceStart / 150));
      } else {
        p.burst.alpha = 0;
      }

      // 湯気（焼いている間だけ。焼き加減のヒントにならないよう、どの食材も同じ動き）
      p.steam.clear();
      if (phase !== "countdown" && it.removedAt === null && ie >= 0) {
        for (let k = 0; k < 5; k++) {
          const t = (now / 1500 + k / 5 + it.index * 0.37) % 1;
          p.steam.circle(Math.sin(t * 6 + k) * w * 0.05 + (k - 2) * w * 0.06, -w * 0.08 - t * w * 0.45, w * (0.015 + t * 0.03))
            .fill({ color: 0xffffff, alpha: Math.sin(t * Math.PI) * 0.18 });
        }
      }

      // 取り出したら焼き加減を描き直して、ズレを表示
      if (it.removedAt !== null && !p.revealed) {
        p.revealed = true;
        p.food.clear();
        drawIngredient(p.food, it.key, 0, 0, w * 0.5, Clock.doneness(it.error));
        p.food.alpha = 1;
        // フライパンから取り出して、お皿へ飛ばす（飛んでいる間は画面全体の座標で動かす）
        p.flyFrom = { x: p.box.x, y: p.box.y + w * 0.06 };
        K.flying.addChild(p.food);
        const v = Clock.verdict(it.error);
        p.result.text = `${it.auto ? "取り出し忘れ！" : v.text}\n${Clock.fmtSigned(it.error)}`;
        p.result.style.fill = VERDICT_COLOR[v.type];
      }
      // お皿へ飛んでいく途中: 山なりに動きながら、お皿の大きさに縮む。着いたらお皿のハンバーガーに加える
      if (p.revealed && !p.plated) {
        const k = Math.min(1, Math.max(0, (now - it.removedAt) / CONFIG.PLATE_FLY_MS));
        const e = 1 - (1 - k) * (1 - k);
        const to = { x: K.plateX, y: K.plateY - K.plateW * 0.3 };
        p.food.position.set(lerp(p.flyFrom.x, to.x, e), lerp(p.flyFrom.y, to.y, e) - Math.sin(Math.PI * k) * w * 0.6);
        p.food.scale.set(lerp(1, K.plateW / (w * 0.5), e));
        if (k >= 1) {
          p.plated = true;
          p.food.visible = false;
          const onPlate = K.pans.filter((q) => q.plated).map((q) => ({ key: q.item.key, error: q.item.error }));
          K.plate.clear();
          drawBurger(K.plate, K.plateX, K.plateY, K.plateW, onPlate);
        }
      }
    }
  };

  // ---- ハンバーガー図鑑 ----
  // 1つのメニューにつき、星1〜3の3段階。名前は「段階の言葉 + 商品名」（例：極上チーズバーガー）
  const tierOf = (stars) => CONFIG.ZUKAN_TIERS.find((t) => t.stars === stars);
  const zukanName = (lv, stars) => `${tierOf(stars).prefix}${lv.menu}`;
  // まだのときの案内（例：「50〜84点でのる」）
  const zukanHint = (stars) => {
    const T = CONFIG.ZUKAN_TIERS;
    const i = T.findIndex((t) => t.stars === stars);
    if (i === T.length - 1) return `${T[i].min}点以上でのる`;
    if (T[i].min === 0) return `${T[i + 1].min - 1}点以下でのる`;
    return `${T[i].min}〜${T[i + 1].min - 1}点でのる`;
  };

  // 図鑑の1マス。e は保存した記録（まだなければ undefined）。
  // compact: 狭い画面用の縦長のマス（広い画面では、左にハンバーガー・右に文字の横長のマス）
  // 戻り値: { c: マス, h: 高さ, paint(h): 指定の高さで背景を描く }
  const zukanCell = (lv, stars, e, w, compact) => {
    const c = new PIXI.Container();
    const bg = new PIXI.Graphics();
    c.addChild(bg);
    const got = !!e;
    const pad = 10;
    const bw = compact ? Math.min(40, w * 0.24) : 34;
    // ハンバーガー：その段階でいちばんよかったときの焼き加減で描く。まだなら黒いシルエット
    const burger = new PIXI.Graphics();
    const items = lv.items.map((it) => ({ key: it.key, error: got && e.bestErrors ? e.bestErrors[it.key] || 0 : 0 }));
    const starT = text("★".repeat(stars) + "☆".repeat(CONFIG.ZUKAN_TIERS.length - stars), 12, got ? C.star : C.sub, { bold: true });
    const tw = compact ? w - pad * 2 : w - (pad + bw * 2 + 10) - pad;
    // 縦長のマスでは、名前は「段階の言葉」と「商品名」、記録は「点数」と「回数」の2行に分ける
    const br = compact ? "\n" : "";
    const nameStr = got ? `${tierOf(stars).prefix}${br}${lv.menu}` : "？？？";
    const infoStr = got ? `ベスト ${e.bestScore}点${compact ? "\n" : "・"}${e.count}回` : zukanHint(stars).replace("で", `${br}で`);
    const center = compact ? { anchor: [0.5, 0], align: "center" } : {};
    const name = text(nameStr, compact ? 12 : 13, got ? C.ketchup : C.text, { bold: true, ...center });
    const info = text(infoStr, 11, got ? C.ink : C.sub, center);
    // 長い文字は折り返さず、マスの幅に入るように小さくする
    for (const t of [name, info, starT]) if (t.width > tw) t.scale.set(tw / t.width);
    let h;
    if (compact) {
      starT.position.set(pad, pad - 2);
      const by = pad + 16 + bw * 1.05;
      drawBurger(burger, w / 2, by, bw, items);
      name.position.set(w / 2, by + bw * 0.16 + 6);
      info.position.set(w / 2, name.y + name.height + 2);
      h = info.y + info.height + pad;
    } else {
      drawBurger(burger, pad + bw, pad + 4 + bw * 1.05, bw, items);
      const tx = pad + bw * 2 + 10;
      starT.position.set(tx, pad - 2);
      name.position.set(tx, starT.y + starT.height);
      info.position.set(tx, name.y + name.height + 2);
      h = Math.max(pad + 4 + bw * 1.2 + pad, info.y + info.height + pad);
    }
    if (!got) {
      burger.tint = 0x7a4a3c;
    }
    c.addChild(burger, starT, name, info);
    const paint = (hh) => {
      bg.clear().roundRect(0, 0, w, hh, 10)
        .fill(got ? C.paper : 0x3a1d19)
        .stroke({ width: 2, color: got ? C.mustard : 0x6a3a30 });
    };
    paint(h);
    return { c, h, paint };
  };

  // 戻り値: { back } ボタン
  const showZukan = (zukan) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const signBottom = drawShop(root, W, H, { sign: "small" });
    const shopParts = root.children.length;

    const T = CONFIG.ZUKAN_TIERS;
    const total = CONFIG.LEVELS.length * T.length;
    const got = CONFIG.LEVELS.reduce((n, lv) => n + T.filter((t) => zukan[`${lv.id}-${t.stars}`]).length, 0);
    const head = text("ハンバーガー図鑑", W < 640 ? 26 : 34, C.mustard, { pop: true, anchor: [0.5, 0] });
    head.position.set(W / 2, signBottom + 10);
    const prog = text(`図鑑にのったハンバーガー  ${got} / ${total}`, 14, C.sub, { anchor: [0.5, 0] });
    prog.position.set(W / 2, head.y + head.height + 2);
    root.addChild(head, prog);

    // メニューごとに1行。広い画面では左にメニュー名、右に星1〜3のマス。狭い画面ではメニュー名の下にマス
    // 広い画面ではメニュー名を左に置く。星の数だけマスが並ぶので、1マスが狭いときは縦長のマスにする
    const labelLeft = W >= 760;
    const gap = 10;
    const areaW = Math.min(W - 32, 1100);
    const x0 = W / 2 - areaW / 2;
    const labelW = labelLeft ? Math.min(190, areaW * 0.2) : 0;
    const cellsX = x0 + (labelLeft ? labelW + gap : 0);
    const cellW = (areaW - (labelLeft ? labelW + gap : 0) - gap * (T.length - 1)) / T.length;
    const compact = cellW < 210;
    let y = prog.y + prog.height + 14;
    for (const lv of CONFIG.LEVELS) {
      // 左に置くときは「No.」と商品名を2行にし、はみ出すなら小さくする
      const label = text(`No.${lv.id}${labelLeft ? "\n" : "  "}${lv.menu}`, 14, C.text, { bold: true });
      if (labelLeft && label.width > labelW) label.scale.set(labelW / label.width);
      const sub = text(`Lv.${lv.id} ${lv.name}`, 11, C.sub);
      const cells = T.map((t) => zukanCell(lv, t.stars, zukan[`${lv.id}-${t.stars}`], cellW, compact));
      const ch = Math.max(...cells.map((k) => k.h));
      cells.forEach((k) => k.paint(ch));
      let cy = y;
      if (!labelLeft) {
        label.position.set(x0, y);
        sub.position.set(x0 + label.width + 8, y + 3);
        cy = y + label.height + 4;
      } else {
        label.position.set(x0, y + 8);
        sub.position.set(x0, label.y + label.height + 2);
      }
      root.addChild(label, sub);
      cells.forEach((k, i) => {
        k.c.position.set(cellsX + i * (cellW + gap), cy);
        root.addChild(k.c);
      });
      y = Math.max(cy + ch, sub.y + sub.height) + gap + (labelLeft ? 0 : 6);
    }

    const back = button("タイトルへ [Esc]", 200, 46, { size: 16 });
    back.position.set(W / 2, y + 10 + 23);
    root.addChild(back);

    // 画面の高さに入りきらないときは、背景はそのままで中身だけ縮める（看板の下端を基準に）
    const need = back.y + 23 + 12;
    if (need > H) {
      const body = new PIXI.Container();
      body.addChild(...root.children.slice(shopParts));
      const k = (H - signBottom) / (need - signBottom);
      body.scale.set(k);
      body.position.set((W - W * k) / 2, signBottom * (1 - k));
      root.addChild(body);
    }
    return { back };
  };

  // ---- 結果画面 ----
  // 戻り値: { retry, back } ボタン
  const showResult = (round, sum, best, isNewBest, zukanNew) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const wide = W >= 900;
    const colW = wide ? W / 2 : W;

    const signBottom = drawShop(root, W, H, { sign: "small" });
    const shopParts = root.children.length; // ここまでがお店の背景（あとで中身だけ縮めるときに使う）

    // 左：レシート（称号・点数・ひとこと）と、トレーにのったハンバーガー
    let leftBottom;
    if (wide) {
      const rw = Math.min(320, colW - 60);
      const receiptBottom = drawReceipt(root, colW / 2, signBottom + 16, rw, round, sum, best, isNewBest, zukanNew);
      // お客さんの感想は、レシートのすぐ下
      const vw = Math.min(400, colW - 60);
      const reviewBottom = drawReview(root, colW / 2 - vw / 2, receiptBottom + 6, vw, sum.review);
      const bw = Math.min(150, (H - reviewBottom - 30) / 1.2);
      if (bw >= 50) {
        const g = new PIXI.Graphics();
        drawBurger(g, colW / 2, reviewBottom + bw * 1.05 + 6, bw, sum.items);
        root.addChild(g);
      }
      leftBottom = reviewBottom;
    } else {
      // 狭い画面：左にレシート、右にハンバーガーを並べる
      const rw = Math.min(260, W * 0.58);
      const top = signBottom + 12;
      const receiptBottom = drawReceipt(root, 16 + rw / 2, top, rw, round, sum, best, isNewBest, zukanNew);
      const ax = 16 + rw + 8;
      const aw = W - ax - 16;
      const bw = Math.min(90, aw / 2);
      const g = new PIXI.Graphics();
      drawBurger(g, ax + aw / 2, (top + receiptBottom) / 2 + bw * 0.5, bw, sum.items);
      root.addChild(g);
      // お客さんの感想は、レシートとハンバーガーの下に横いっぱい
      leftBottom = drawReview(root, 16, receiptBottom + 4, W - 32, sum.review);
    }

    // 右：時間の線（目標と、実際に取り出した時刻）
    const x0 = wide ? W / 2 + 20 : 20;
    const cw = (wide ? W / 2 : W) - 60;
    let y = wide ? Math.max(H * 0.12, signBottom + 20) : leftBottom + 16;
    const head = text("目標と、取り出した瞬間のズレ", 18, C.text, { bold: true });
    head.position.set(x0, y);
    root.addChild(head);
    y += 40;

    // 横軸は焼き始めの合図からの時間。各食材の線は、フライパンに入れた時刻（drop）から始まる
    const maxT = Math.max(...sum.items.map((it) => it.drop + Math.max(it.target, it.target + it.error))) + 1000;
    // 左の名前の欄は、いちばん長い名前（「焼きパイナップル 4秒」など）が入る幅にする
    const names = sum.items.map((it) => text(`${it.name}  ${Clock.fmtTarget(it.target)}`, 15, C.text, { bold: true, anchor: [0, 0.5] }));
    const labelW = Math.max(110, ...names.map((t) => t.width + 14));
    const sx = (ms) => x0 + labelW + ((cw - labelW) * ms) / maxT;
    const chart = new PIXI.Graphics();
    root.addChild(chart);
    // 目盛り（1秒ごと）
    const rowH = wide ? 56 : 50;
    const rowsH = sum.items.length * rowH;
    for (let s = 0; s * 1000 <= maxT; s++) {
      const gx = sx(s * 1000);
      chart.moveTo(gx, y - 4).lineTo(gx, y + rowsH).stroke({ width: 1, color: 0xffffff, alpha: s % 5 === 0 ? 0.25 : 0.08 });
      if (s % (maxT > 10000 ? 2 : 1) === 0) {
        const tl = text(`${s}`, 11, C.sub, { anchor: [0.5, 0], mono: true });
        tl.position.set(gx, y + rowsH + 4);
        root.addChild(tl);
      }
    }
    const unit = text("秒（合図から）", 11, C.sub, { anchor: [1, 0] });
    unit.position.set(x0 + labelW - 8, y + rowsH + 4);
    root.addChild(unit);

    sum.items.forEach((it, i) => {
      const ry = y + i * rowH + 22;
      const name = names[i];
      name.position.set(x0, ry - 7);
      const pts = text(`${it.score}点`, 12, C.sub, { anchor: [0, 0.5] });
      pts.position.set(x0, ry + 11);
      root.addChild(name, pts);
      const col = VERDICT_COLOR[it.verdict.type];
      const goal = it.drop + it.target; // 目標の時刻
      const end = goal + it.error; // 取り出した時刻
      // 焼いていた時間（フライパンに入ってから、目標か取り出しの早いほうまで）
      chart.moveTo(sx(it.drop), ry).lineTo(sx(Math.min(goal, end)), ry).stroke({ width: 4, color: 0xffffff, alpha: 0.3, cap: "round" });
      // ズレ（目標と取り出した瞬間のあいだ）を判定の色で太く
      if (Math.abs(it.error) > 0) chart.moveTo(sx(goal), ry).lineTo(sx(end), ry).stroke({ width: 10, color: col, alpha: 0.85 });
      // 目標の線と「目標」の文字
      chart.moveTo(sx(goal), ry - 13).lineTo(sx(goal), ry + 13).stroke({ width: 3, color: 0xffffff });
      const gl = text("目標", 11, C.text, { anchor: [0.5, 0] });
      gl.position.set(sx(goal), ry + 14);
      root.addChild(gl);
      // 取り出した瞬間の丸と、ズレの秒数
      chart.circle(sx(end), ry, 7).fill(col).stroke({ width: 2, color: C.bg });
      const e = text(Clock.fmtSigned(it.error), 12, col, { anchor: [0.5, 1], mono: true, bold: true });
      e.position.set(sx(end), ry - 11);
      root.addChild(e);
    });
    y += rowsH + 26;

    // 凡例（見本の形をそのまま描く）
    const legend = [
      { label: "焼いていた時間", draw: (g, lx, ly) => g.moveTo(lx, ly).lineTo(lx + 22, ly).stroke({ width: 4, color: 0xffffff, alpha: 0.3, cap: "round" }) },
      { label: "目標", draw: (g, lx, ly) => g.moveTo(lx + 11, ly - 8).lineTo(lx + 11, ly + 8).stroke({ width: 3, color: 0xffffff }) },
      { label: "ズレ（青は早い・赤は遅い）", draw: (g, lx, ly) => {
        g.moveTo(lx, ly).lineTo(lx + 11, ly).stroke({ width: 10, color: C.early, alpha: 0.85 });
        g.moveTo(lx + 11, ly).lineTo(lx + 22, ly).stroke({ width: 10, color: C.late, alpha: 0.85 });
      } },
      { label: "取り出した瞬間", draw: (g, lx, ly) => g.circle(lx + 11, ly, 6).fill(C.accent) },
    ];
    let lx = x0;
    for (const item of legend) {
      const t = text(item.label, 12, C.sub, { anchor: [0, 0.5] });
      const itemW = 28 + t.width + 18;
      if (lx > x0 && lx + itemW > x0 + cw) { lx = x0; y += 22; } // 入りきらなければ折り返す
      item.draw(chart, lx, y + 8);
      t.position.set(lx + 28, y + 8);
      root.addChild(t);
      lx += itemW;
    }
    y += 34;

    const notes = text(`${sum.habit}\n${sum.scale}`, 14, C.text, { wrap: cw, lineHeight: 22 });
    notes.position.set(x0, y);
    root.addChild(notes);
    y += notes.height + 22;

    const bw2 = Math.min(190, (W - 60) / 2);
    const retry = button("もう一度 [Enter]", bw2, 50, { primary: true, size: bw2 < 180 ? 15 : 17 });
    const back = button("レベル選択 [Esc]", bw2, 50, { size: bw2 < 180 ? 15 : 17 });
    const btnY = wide ? Math.min(H - 40, Math.max(y + 25, H * 0.8)) : y + 25;
    retry.position.set(x0 + bw2 / 2, btnY);
    back.position.set(x0 + bw2 * 1.5 + 20, btnY);
    root.addChild(retry, back);

    // 画面の高さに入りきらないときは、お店の背景はそのままで、中身だけ縮めて中央にそろえる（看板の下端を基準に縮める）
    const need = Math.max(btnY + 25, leftBottom) + 12;
    if (need > H) {
      const body = new PIXI.Container();
      body.addChild(...root.children.slice(shopParts));
      const k = (H - signBottom) / (need - signBottom);
      body.scale.set(k);
      body.position.set((W - W * k) / 2, signBottom * (1 - k));
      root.addChild(body);
    }
    return { retry, back };
  };

  return { init, showTitle, showKitchen, updateKitchen, showResult, showZukan };
})();
