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
        .stroke({ width: 2, color: opts.primary ? 0xffd08a : opts.extra ? C.late : 0x5a4a40 });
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

  // ハンバーガーを積み上げて描く（結果画面）。items は summary の items
  const drawBurger = (g, x, y, w, items) => {
    const get = (key) => items.find((it) => it.key === key);
    // お皿
    g.ellipse(x, y + w * 0.04, w * 0.85, w * 0.12).fill(0xf2efe8);
    g.ellipse(x, y + w * 0.02, w * 0.62, w * 0.07).fill(0xe2ded5);
    let top = y;
    const bun = get("bun");
    if (bun) top -= drawBunBottom(g, x, top, w, Clock.doneness(bun.error));
    for (const key of ["patty", "cheese", "bacon"]) {
      const it = get(key);
      if (!it) continue;
      const d = Clock.doneness(it.error);
      if (key === "patty") top -= drawPatty(g, x, top, w, d);
      if (key === "cheese") top -= drawCheese(g, x, top, w, d);
      if (key === "bacon") top -= drawBacon(g, x, top, w, d);
    }
    if (bun) drawBunTop(g, x, top - w * 0.01, w, Clock.doneness(bun.error));
  };

  // ---- フライパン ----
  const drawPan = (g, w) => {
    g.roundRect(w * 0.46, -w * 0.035, w * 0.42, w * 0.07, w * 0.03).fill(0x2a2a2e); // 取っ手
    g.ellipse(0, 0, w * 0.5, w * 0.2).fill(C.panRim);
    g.ellipse(0, 0, w * 0.45, w * 0.16).fill(C.pan);
  };

  // ---- タイトル画面 ----
  // 戻り値: レベルごとのボタン
  const showTitle = (best) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const compact = W < 720;

    const title = text("同時調理キッチン", compact ? 34 : 52, C.text, { bold: true, anchor: [0.5, 0] });
    title.position.set(W / 2, H * 0.07);
    // 遊び方を、起こる順に3つの手順で書く（左そろえのまとまりを画面の中央に置く）
    const lead = text(
      [
        "1．食材がフライパンに入った瞬間から、数え始める",
        `2．タイマーは${CONFIG.SHOW_ELAPSED_MS / 1000}秒で消える。あとは頭の中で数えつづける`,
        `3．目標の時間がたったと思ったら、キー（${CONFIG.KEYS.join("・").toUpperCase()}）かクリックで取り出す`,
      ].join("\n"),
      compact ? 14 : 17, C.sub, { anchor: [0.5, 0], align: "left", wrap: W * 0.9, lineHeight: compact ? 22 : 28 },
    );
    lead.position.set(W / 2, title.y + title.height + 16);
    root.addChild(title, lead);

    // 調理中のハンバーガーの飾り
    const deco = new PIXI.Graphics();
    const dw = compact ? 90 : 120;
    drawBurger(deco, W / 2, lead.y + lead.height + dw * 0.9, dw, [
      { key: "bun", error: 0 }, { key: "patty", error: 0 }, { key: "cheese", error: 0 },
    ]);
    root.addChild(deco);

    const cols = compact ? 2 : 4;
    const bw = Math.min(220, (W - 40 - (cols - 1) * 16) / cols);
    const bh = 132;
    const top = lead.y + lead.height + dw * 1.25;
    const buttons = CONFIG.LEVELS.map((lv, i) => {
      const recipe = lv.items.map((it) => `${CONFIG.INGREDIENTS[it.key].name}${it.target / 1000}秒`).join(" ");
      const b = best[lv.id];
      const sub = `${lv.note}\n${recipe}\n${b !== undefined ? `ベスト ${b}点` : "未挑戦"}`;
      const btn = button(`Lv.${lv.id} ${lv.name}`, bw, bh, { sub, primary: lv.id === 3, extra: lv.extra });
      const col = i % cols;
      const row = Math.floor(i / cols);
      // 最後の段は、ボタンの数に合わせて中央にそろえる
      const inRow = Math.min(cols, CONFIG.LEVELS.length - row * cols);
      const totalW = inRow * bw + (inRow - 1) * 16;
      btn.position.set(W / 2 - totalW / 2 + bw / 2 + col * (bw + 16), top + bh / 2 + row * (bh + 16));
      root.addChild(btn);
      return btn;
    });

    // ボタンの段のすぐ下に置く（画面の下端に固定すると、ボタンと重なることがある）
    const rows = Math.ceil(CONFIG.LEVELS.length / cols);
    const hint = text(`キーボードの 1〜${CONFIG.LEVELS.length} でもレベルを選べます`, 13, C.sub, { anchor: [0.5, 0] });
    hint.position.set(W / 2, top + rows * bh + (rows - 1) * 16 + 14);
    root.addChild(hint);
    return buttons;
  };

  // ---- キッチン画面 ----
  // 戻り値: フライパンごとの、押せる部品
  const showKitchen = (round) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const n = round.items.length;
    const slot = Math.min(260, (W - 40) / n);
    const pw = slot * 0.78; // フライパンの幅
    const header = text(`Lv.${round.level.id} ${round.level.name}`, 18, C.sub, { anchor: [0.5, 0] });
    header.position.set(W / 2, 18);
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
    root.addChild(stove, header, big, msg);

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
      // 入る前の案内。エクストラでは、いつ入るかを書く（狭い画面では短く）
      const s = it.drop / 1000;
      const waitText = !round.level.extra ? "まだ数えない"
        : pw >= 120 ? (it.drop ? `合図の${s}秒後に入る` : "合図と同時に入る") : `+${s}秒で入る`;
      box.addChild(...parts, burst);
      box.eventMode = "static";
      box.cursor = "pointer";
      box.hitArea = new PIXI.Rectangle(-pw * 0.6, -pw * 0.75, pw * 1.4, bottom + pw * 0.75);
      root.addChild(box);
      return { box, food, fire, steam, frame, ring, burst, capBg, capText, kc, status, result, bottom, waitText, item: it, state: null, revealed: false, plated: false, w: pw };
    });

    // お皿：取り出した食材がここに飛んできて、ハンバーガーに積み上がる
    const plateW = Math.min(140, H * 0.14, W * 0.3);
    const labelsBottom = panY + Math.max(...pans.map((p) => p.bottom));
    const plateY = Math.min(H - plateW * 0.2, labelsBottom + plateW * 0.95 + 8);
    const plate = new PIXI.Graphics();
    drawBurger(plate, W / 2, plateY, plateW, []);
    root.addChild(plate);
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
      K.big.text = "完成！";
      K.msg.text = "盛りつけ中…";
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
        p.status.text = state === "wait" ? p.waitText
          : state === "count" ? (w >= 170 ? `${Clock.fmtTarget(it.target)}たったと思ったら ${key} を押す` : `${Clock.fmtTarget(it.target)}たったら ${key}`)
          : "";
        p.status.style.fill = state === "count" ? C.text : round.level.extra ? C.accent : C.sub;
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

  // ---- 結果画面 ----
  // 戻り値: { retry, back } ボタン
  const showResult = (round, sum, best, isNewBest) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const wide = W >= 900;
    const colW = wide ? W / 2 : W;

    // 左：ハンバーガーと称号
    const rank = text(sum.rank.title, wide ? 40 : 28, C.accent, { bold: true, anchor: [0.5, 0] });
    rank.position.set(colW / 2, wide ? H * 0.1 : 16);
    const score = text(`平均 ${Math.round(sum.avg)} 点${isNewBest ? "　ベスト更新！" : `　（ベスト ${best} 点）`}`, wide ? 20 : 16, C.text, { anchor: [0.5, 0] });
    score.position.set(colW / 2, rank.y + rank.height + 6);

    // ハンバーガーは (by) を皿の位置として上に積み上がる（4品で幅の約1倍の高さ）。
    // 縦に並べる狭い画面では小さめにして、称号の文字の下から積み上げる
    const bw = wide ? Math.min(colW * 0.45, H * 0.28, 260) : Math.min(colW * 0.35, H * 0.16, 200);
    const by = wide ? H * 0.5 : score.y + score.height + bw * 1.05;
    const g = new PIXI.Graphics();
    drawBurger(g, colW / 2, by, bw, sum.items);
    root.addChild(g);

    const comment = text(sum.rank.comment, wide ? 16 : 14, C.sub, { anchor: [0.5, 0] });
    comment.position.set(colW / 2, by + bw * 0.25);
    root.addChild(rank, score, comment);

    // 右：時間の線（目標と、実際に取り出した時刻）
    const x0 = wide ? W / 2 + 20 : 20;
    const cw = (wide ? W / 2 : W) - 60;
    let y = wide ? H * 0.12 : comment.y + 40;
    const head = text("目標と、取り出した瞬間のズレ", 18, C.text, { bold: true });
    head.position.set(x0, y);
    root.addChild(head);
    y += 40;

    // 横軸は焼き始めの合図からの時間。各食材の線は、フライパンに入れた時刻（drop）から始まる
    const maxT = Math.max(...sum.items.map((it) => it.drop + Math.max(it.target, it.target + it.error))) + 1000;
    const labelW = 110;
    const sx = (ms) => x0 + labelW + ((cw - labelW) * ms) / maxT;
    const chart = new PIXI.Graphics();
    root.addChild(chart);
    // 目盛り（1秒ごと）
    const rowH = 56;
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
      const name = text(`${it.name}  ${Clock.fmtTarget(it.target)}`, 15, C.text, { bold: true, anchor: [0, 0.5] });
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
    const btnY = Math.min(H - 40, Math.max(y + 25, wide ? H * 0.8 : y + 25));
    retry.position.set(x0 + bw2 / 2, btnY);
    back.position.set(x0 + bw2 * 1.5 + 20, btnY);
    root.addChild(retry, back);
    return { retry, back };
  };

  return { init, showTitle, showKitchen, updateKitchen, showResult };
})();
