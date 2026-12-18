// 描画：PixiJS で画面を描く（タイトル・キッチン・結果）
// （画面を書きかえるだけ。ラウンドの状態は変えない。操作の受けつけは main.js が行う）
const Draw = (() => {
  const C = CONFIG.COLORS;
  let app = null;
  let scene = null; // いま表示している画面のコンテナ
  let K = null; // キッチン画面の部品

  let logoTex = null; // タイトルのロゴ画像（なければ文字の看板）
  let touch = false; // スマホなど、指でさわって操作する画面（キーボードの案内を出さず「タップ」と書く）
  const init = (pixiApp, logo = null, opts = {}) => {
    app = pixiApp;
    logoTex = logo;
    touch = !!opts.touch;
    // 演出（紙吹雪・火花・跳ねる文字）は、画面のいちばん手前の専用の層に描く
    fxLayer = new PIXI.Container();
    fxG = new PIXI.Graphics();
    fxLayer.addChild(fxG);
    app.stage.addChild(fxLayer);
  };

  const clearScene = () => {
    if (scene) scene.destroy({ children: true });
    scene = new PIXI.Container();
    app.stage.addChildAt(scene, 0); // 演出の層より奥に置く
    K = null;
    resetFx();
    return scene;
  };

  // ---- 演出（紙吹雪・星・火花・煙・跳ねる文字・画面のゆれ・フラッシュ） ----
  // 見た目の飾りだけで、ラウンドの状態には関係しない。粒は毎フレーム1つの Graphics に描き直す
  let fxLayer = null;
  let fxG = null;
  let parts = []; // 飛んでいる粒
  let pops = []; // 跳ねる文字
  let anims = []; // 画面ごとの、時間で動く部品。毎フレーム anim(now) を呼ぶ
  let shake = { at: -1e9, dur: 1, amp: 0 };
  let flash = null;
  let fxNow = 0; // 最新の時刻（tick と updateKitchen で受け取る）
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const easeOut = (k) => 1 - (1 - k) ** 3;
  const backOut = (k) => 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2; // 少し行きすぎて戻る
  const bounceOut = (k) => {
    if (k < 1 / 2.75) return 7.5625 * k * k;
    if (k < 2 / 2.75) return 7.5625 * (k -= 1.5 / 2.75) * k + 0.75;
    if (k < 2.5 / 2.75) return 7.5625 * (k -= 2.25 / 2.75) * k + 0.9375;
    return 7.5625 * (k -= 2.625 / 2.75) * k + 0.984375;
  };

  const resetFx = () => {
    parts = [];
    anims = [];
    flash = null;
    shake = { at: -1e9, dur: 1, amp: 0 };
    for (const p of pops) p.t.destroy();
    pops = [];
  };

  // 粒を1つ出す。kind: confetti（紙吹雪）/ star（星）/ spark（火花）/ smoke（煙）/ ring（広がる輪）/ rain（雨つぶ）
  // 速さは 1秒あたりのピクセル。grav は下向きの加速、drag は空気の抵抗
  const spawn = (kind, x, y, o = {}) => {
    parts.push({ vx: 0, vy: 0, grav: 0, drag: 0, rot: rand(0, 6.28), vr: 0, size: 6, grow: 0, color: 0xffffff, alpha: 1, life: 1000,
      ...o, kind, x, y, born: fxNow + (o.delay || 0) });
  };
  // (x, y) から n 個をまとめて飛ばす。dir は向き（上が -π/2）、spread は広がりの角度
  const burst = (kind, x, y, n, o = {}) => {
    const { speed = 300, spread = Math.PI * 2, dir = -Math.PI / 2, colors, ...rest } = o;
    for (let i = 0; i < n; i++) {
      const a = dir + (Math.random() - 0.5) * spread;
      const v = speed * rand(0.35, 1);
      spawn(kind, x, y, {
        ...rest,
        vx: Math.cos(a) * v, vy: Math.sin(a) * v, vr: rand(-9, 9),
        color: colors ? pick(colors) : rest.color ?? 0xffffff,
        size: (rest.size || 6) * rand(0.7, 1.25),
        life: (rest.life || 1000) * rand(0.75, 1.1),
      });
    }
  };
  const confetti = (x, y, n, dir, o = {}) =>
    burst("confetti", x, y, n, { dir, spread: 0.8, speed: 1100, grav: 1000, drag: 2.2, size: 11, life: 2800, colors: CONFIG.FX.CONFETTI, ...o });
  const firework = (x, y, color) => {
    burst("spark", x, y, 46, { speed: 340, grav: 160, drag: 1.4, size: 3.6, life: 1200, colors: [color, color, 0xffffff] });
    spawn("ring", x, y, { size: 6, grow: 90, color, life: 450, width: 3 });
  };
  const shakeScreen = (amp, dur) => { shake = { at: fxNow, dur, amp }; };
  const flashScreen = (color, alpha, dur) => { flash = { color, alpha, dur, at: fxNow }; };

  // 跳ねて出てくる文字（「PERFECT!!」など）。少しのあいだ止まり、上へ浮かびながら消える
  const popText = (str, x, y, o = {}) => {
    const size = o.size || 40;
    const t = new PIXI.Text({
      text: str,
      style: {
        fontFamily: CONFIG.FONT_POP, fontSize: size, fill: o.color ?? C.mustard, align: "center",
        stroke: { color: o.stroke ?? 0x2a1311, width: Math.max(4, size * 0.16), join: "round" },
        dropShadow: { color: 0x000000, alpha: 0.35, distance: size * 0.08, blur: 0, angle: Math.PI / 2 },
      },
    });
    t.anchor.set(0.5);
    t.position.set(x, y);
    t.rotation = o.rot ?? rand(-0.12, 0.12);
    t.scale.set(0);
    fxLayer.addChild(t);
    pops.push({ t, born: fxNow, dur: o.dur || 1000, y0: y, rise: o.rise ?? 36 });
  };

  // 放射状の光（できあがりや、星4つ以上のハンバーガーの後ろでくるくる回す）
  const sunburst = (r, color) => {
    const g = new PIXI.Graphics();
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const b = a + Math.PI / n;
      g.moveTo(0, 0).lineTo(Math.cos(a) * r, Math.sin(a) * r).lineTo(Math.cos(b) * r, Math.sin(b) * r).closePath();
    }
    g.fill({ color, alpha: 0.22 });
    g.circle(0, 0, r * 0.45).fill({ color, alpha: 0.12 });
    return g;
  };

  // 毎フレーム呼ぶ（どの画面でも）。演出を進めて描き直す
  const tick = (now) => {
    const dt = Math.min(0.05, Math.max(0, (now - fxNow) / 1000));
    fxNow = now;
    for (const a of anims) a(now);
    // 画面のゆれ（だんだん小さくなる）
    if (scene) {
      const k = (now - shake.at) / shake.dur;
      const amp = k < 1 ? shake.amp * (1 - k) : 0;
      scene.position.set(amp ? rand(-amp, amp) : 0, amp ? rand(-amp, amp) : 0);
    }
    fxG.clear();
    if (flash) {
      const k = (now - flash.at) / flash.dur;
      if (k >= 1) flash = null;
      else fxG.rect(0, 0, app.screen.width, app.screen.height).fill({ color: flash.color, alpha: flash.alpha * (1 - k) });
    }
    parts = parts.filter((p) => now - p.born < p.life);
    for (const p of parts) {
      const age = now - p.born;
      if (age < 0) continue; // まだ出番前
      p.vy += p.grav * dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const k = age / p.life;
      const a = p.alpha * (k > 0.7 ? (1 - k) / 0.3 : 1);
      if (p.kind === "confetti") {
        // 紙が裏返るように、幅を伸び縮みさせる
        const c = Math.cos(p.rot);
        const sn = Math.sin(p.rot);
        const hw = p.size / 2;
        const hh = p.size * 0.3 * Math.abs(Math.cos(p.rot * 1.7)) + 0.6;
        fxG.poly([
          p.x - c * hw + sn * hh, p.y - sn * hw - c * hh, p.x + c * hw + sn * hh, p.y + sn * hw - c * hh,
          p.x + c * hw - sn * hh, p.y + sn * hw + c * hh, p.x - c * hw - sn * hh, p.y - sn * hw + c * hh,
        ]).fill({ color: p.color, alpha: a });
      } else if (p.kind === "star") {
        const r = p.size * (1 - k * 0.5);
        fxG.star(p.x, p.y, 5, r, r * 0.45, p.rot).fill({ color: p.color, alpha: a });
      } else if (p.kind === "spark") {
        const r = p.size * (1 - k * 0.6);
        fxG.circle(p.x, p.y, r * 2.2).fill({ color: p.color, alpha: a * 0.22 });
        fxG.circle(p.x, p.y, r).fill({ color: p.color, alpha: a });
      } else if (p.kind === "smoke") {
        fxG.circle(p.x, p.y, p.size * (1 + k * p.grow)).fill({ color: p.color, alpha: p.alpha * (1 - k) });
      } else if (p.kind === "ring") {
        fxG.circle(p.x, p.y, p.size + p.grow * easeOut(k)).stroke({ width: (p.width || 5) * (1 - k) + 1, color: p.color, alpha: p.alpha * (1 - k) });
      } else if (p.kind === "rain") {
        fxG.moveTo(p.x, p.y).lineTo(p.x - p.vx * 0.025, p.y - p.vy * 0.025).stroke({ width: 2, color: p.color, alpha: a });
      }
    }
    // 跳ねる文字: 0.18秒で大きく出て → 止まる → 最後の3割で浮かびながら消える
    pops = pops.filter((q) => {
      const age = now - q.born;
      if (age >= q.dur) { q.t.destroy(); return false; }
      const k = age / q.dur;
      q.t.scale.set(age < 180 ? 0.2 + 0.8 * backOut(age / 180) : 1);
      const fade = clamp01((k - 0.7) / 0.3);
      q.t.alpha = 1 - fade;
      q.t.y = q.y0 - q.rise * easeOut(fade);
      return true;
    });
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

  // 文字が幅 w に入りきらなければ、折り返さずに小さくする（言葉の途中で改行されないように）
  const fitWidth = (t, w) => {
    t.scale.set(1);
    if (t.width > w) t.scale.set(w / t.width);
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
    b.setLabel = (str) => { t.text = str; };
    b.eventMode = "static";
    b.cursor = "pointer";
    b.on("pointerover", () => { paint(true); b.scale.set(1.05); }).on("pointerout", () => { paint(false); b.scale.set(1); });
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
  // 木のカウンター（上端の y が ct）
  const drawCounter = (g, W, H, ct) => {
    g.rect(0, ct, W, H - ct).fill(C.wood);
    for (let x = 30; x < W; x += 60) g.rect(x, ct + 12, 2, H - ct - 12).fill({ color: 0x000000, alpha: 0.15 }); // 板の継ぎ目
    g.rect(0, ct, W, 10).fill(C.woodTop);
    g.rect(0, ct + 10, W, 3).fill({ color: 0x000000, alpha: 0.25 });
  };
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
    if (opts.counterTop !== undefined) drawCounter(g, W, H, opts.counterTop);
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
  // maxW: 紙の幅の上限（入りきらなければ文字を小さくする）
  const drawTicketStrip = (root, cx, y, round, maxW = Infinity) => {
    const t = text(`ご注文 ${orderNo(round)}　${round.level.menu}（Lv.${round.level.id}）`, 13, C.ink, { bold: true, anchor: [0.5, 0] });
    if (t.width + 24 > maxW) t.scale.set((maxW - 24) / t.width);
    const g = new PIXI.Graphics();
    g.rect(cx - t.width / 2 - 12, y, t.width + 24, t.height + 8).fill(C.paper);
    t.position.set(cx, y + 4);
    root.addChild(g, t);
    return y + t.height + 8;
  };

  // レシート（結果画面）。(cx, top) は上の中心、w は幅。戻り値は下端の y
  // zukanNew: 図鑑に新しくのったときの星の数（のらなければ null）
  // refs: 結果発表で動かす部品（紙・称号・点数・ベスト・図鑑の行）を入れて返す
  const drawReceipt = (root, cx, top, w, round, sum, best, isNewBest, zukanNew, refs = {}) => {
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
    refs.title = text(sum.rank.title, narrow ? 22 : 30, C.ketchup, { pop: true, align: "center", wrap: w - 20 });
    add(refs.title, 4);
    refs.score = text(`平均 ${Math.round(sum.avg)} 点`, narrow ? 17 : 20, C.ink, { bold: true });
    add(refs.score, 2);
    refs.best = text(isNewBest ? "ベスト更新！" : `ベスト ${best} 点`, 13, isNewBest ? C.ketchup : C.ink, { bold: isNewBest });
    add(refs.best, 6);
    add(text(sum.rank.comment, 12, C.ink, { align: "center", wrap: w - 28 }), 6);
    if (zukanNew) {
      refs.zukan = text(`図鑑に登録！ ${zukanName(round.level, zukanNew)}`, 13, C.ketchup, { bold: true, align: "center", wrap: w - 24 });
      add(refs.zukan, 6);
    }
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
    refs.c = c;
    return top + h + 8;
  };

  // お客さんの感想（顔と吹き出し）。(x, y) は左上、w は全体の幅。戻り値は下端の y
  // refs: 結果発表で動かす部品（全体・星の文字・顔の位置）を入れて返す
  const drawReview = (root, x, y, w, review, refs = {}) => {
    const r = 24; // 顔の半径
    const fx = x + r + 4;
    const fy = y + r + 8;
    // 顔を中心にぽんと出せるように、まとめて1つの入れ物に入れる
    const c = new PIXI.Container();
    c.pivot.set(fx, fy);
    c.position.set(fx, fy);
    root.addChild(c);
    Object.assign(refs, { c, fx, fy, r });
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
    c.addChild(g);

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
    c.addChild(bubble, stars, say);
    refs.stars = stars;
    return Math.max(y + bh, fy + r * 1.75) + 8;
  };

  // ---- タイトル画面 ----
  // むずかしさの炎のアイコン（(x, y) は下の中心、s は高さ）
  const drawFlame = (g, x, y, s, on) => {
    const w = s * 0.36;
    g.moveTo(x - w, y - s * 0.3).quadraticCurveTo(x - w, y, x, y).quadraticCurveTo(x + w, y, x + w, y - s * 0.3)
      .quadraticCurveTo(x + w * 0.9, y - s * 0.65, x, y - s).quadraticCurveTo(x - w * 0.1, y - s * 0.6, x - w * 0.45, y - s * 0.62)
      .quadraticCurveTo(x - w * 1.05, y - s * 0.5, x - w, y - s * 0.3)
      .fill(on ? 0xff6a1f : 0xd8cfc0);
    if (on) g.circle(x, y - s * 0.22, w * 0.5).fill(0xffd45a);
  };

  // レベルを選ぶメニューのカード。上の帯にレベル、まん中に作るハンバーガー、下にむずかしさ・ベスト・図鑑の集まり具合
  // got: そのメニューで図鑑にのった段階の星の数の一覧
  // minH: カードの高さ（並べたカードの高さをそろえるとき）
  // 戻り値: { c: カード（押せる）, h: 高さ, burger, glow }
  const levelCard = (lv, w, bestScore, got, minH = 0) => {
    const c = new PIXI.Container();
    const slim = w < 170;
    const headH = slim ? 30 : 34;
    const pad = 10;
    const bgG = new PIXI.Graphics();
    const glow = new PIXI.Graphics(); // 選んでいるとき・エクストラの光る枠
    const head = new PIXI.Graphics();
    c.addChild(glow, bgG, head);

    // 上の帯：「Lv.1 練習」
    const title = text(`Lv.${lv.id} ${lv.name}`, slim ? 14 : 17, lv.extra ? C.mustard : 0xffffff, { pop: true, anchor: [0.5, 0.5] });
    if (title.width > w - 16) title.scale.set((w - 16) / title.width);
    title.position.set(lv.extra ? -10 : 0, headH / 2);
    c.addChild(title);

    // 作るハンバーガー（そのレベルの食材を、ちょうどよい焼き加減で）
    const bs = Math.min(w * 0.36, 64);
    const burger = new PIXI.Graphics();
    const by = headH + pad + bs * (0.95 + 0.12 * Math.max(0, lv.items.length - 2));
    drawBurger(burger, 0, 0, bs, lv.items.map((it) => ({ key: it.key, error: 0 })));
    c.addChild(burger);

    let y = by + bs * 0.2 + 8;
    const menu = text(lv.menu, slim ? 12 : 14, C.ink, { bold: true, anchor: [0.5, 0] });
    if (menu.width > w - 14) menu.scale.set((w - 14) / menu.width);
    menu.position.set(0, y);
    c.addChild(menu);
    y += menu.height + 2;
    if (!slim) {
      const note = text(lv.note, 11, 0x7a6a5c, { anchor: [0.5, 0] });
      note.isNote = true;
      if (note.width > w - 14) note.scale.set((w - 14) / note.width);
      note.position.set(0, y);
      c.addChild(note);
      y += note.height + 4;
    }

    // むずかしさ（炎の数）
    const icons = new PIXI.Graphics();
    const fs = slim ? 12 : 14;
    const n = CONFIG.LEVELS.length;
    for (let i = 0; i < n; i++) drawFlame(icons, (i - (n - 1) / 2) * fs * 0.95, y + fs, fs, i < lv.id);
    c.addChild(icons);
    y += fs + 8;

    // ベストの点数（まだなら「未挑戦」）と、図鑑の星（のった段階だけ色がつく）
    const played = bestScore !== undefined;
    const pill = text(played ? `BEST ${bestScore}点` : "未挑戦", slim ? 11 : 12, played ? 0x3a1408 : 0x8a7a6c, { bold: true, anchor: [0.5, 0.5] });
    const pw = pill.width + 16;
    const ph = pill.height + 6;
    const pillG = new PIXI.Graphics();
    pillG.roundRect(-pw / 2, y, pw, ph, ph / 2).fill(played ? C.mustard : 0xe8dfd0);
    pill.position.set(0, y + ph / 2);
    c.addChild(pillG, pill);
    y += ph + 5;
    const tiers = CONFIG.ZUKAN_TIERS;
    const stars = text(tiers.map((t) => (got.includes(t.stars) ? "★" : "☆")).join(""), slim ? 11 : 12, got.length ? C.star : 0xc8bcac, { anchor: [0.5, 0] });
    const zl = text(`図鑑 ${got.length}/${tiers.length}`, 10, 0x8a7a6c, { anchor: [0.5, 0] });
    stars.position.set(0, y);
    zl.position.set(0, y + stars.height - 1);
    c.addChild(stars, zl);
    // 高さをそろえて余った分は、下の段（むずかしさ・ベスト・図鑑）を下へ、ハンバーガーと名前をまん中寄りへずらす
    const natural = zl.y + zl.height + pad;
    const h = Math.max(minH, natural);
    const extraH = h - natural;
    for (const o of [icons, pillG, pill, stars, zl]) o.y += extraH;
    for (const o of [menu, ...c.children.filter((o) => o.isNote)]) o.y += extraH / 2;
    const by2 = by + extraH / 2;

    // 紙のカード（上の帯はケチャップ色。エクストラは黒に金）
    const top = 0;
    bgG.roundRect(-w / 2 + 4, top + 5, w, h, 14).fill({ color: 0x000000, alpha: 0.3 });
    bgG.roundRect(-w / 2, top, w, h, 14).fill(C.paper).stroke({ width: 3, color: lv.extra ? C.mustard : 0xffffff, alpha: lv.extra ? 1 : 0.6 });
    head.roundRect(-w / 2, top, w, headH, 14).fill(lv.extra ? C.ink : C.ketchup);
    head.rect(-w / 2, top + headH - 12, w, 12).fill(lv.extra ? C.ink : C.ketchup);
    glow.roundRect(-w / 2 - 5, top - 5, w + 10, h + 10, 18).stroke({ width: 6, color: lv.extra ? 0xff6a1f : C.mustard });
    glow.alpha = 0;

    // エクストラの帯（右上に斜めにかける）
    if (lv.extra) {
      const rib = new PIXI.Container();
      const rg = new PIXI.Graphics();
      rg.rect(-50, -9, 100, 18).fill(C.ketchup);
      const rt = text("EXTRA", 10, 0xffffff, { bold: true, anchor: [0.5, 0.5], letterSpacing: 1 });
      rib.addChild(rg, rt);
      rib.position.set(w / 2 - 17, top + 17);
      rib.rotation = Math.PI / 4;
      // カードの外にはみ出した部分を切りとる
      const mask = new PIXI.Graphics();
      mask.roundRect(-w / 2, top, w, h, 14).fill(0xffffff);
      c.addChild(mask, rib);
      rib.mask = mask;
    }

    // カードの中心を基準に大きくできるように、中心を上下のまん中にする
    c.pivot.set(0, h / 2);
    c.eventMode = "static";
    c.cursor = "pointer";
    c.hitArea = new PIXI.Rectangle(-w / 2, top, w, h);
    c.hover = false;
    c.on("pointerover", () => { c.hover = true; }).on("pointerout", () => { c.hover = false; });
    burger.position.set(0, by2);
    return { c, h, burger, glow, by: by2 };
  };

  // BGM のオン・オフのボタンの文字
  const bgmLabel = (on) => `♪ BGM ${on ? "オン" : "オフ"}`;

  // 戻り値: { levels: レベルごとのカード, zukan: 図鑑のボタン, bgm: BGM のボタン（指でさわる画面だけ。ほかは null） }
  // zukan: 図鑑の記録（カードに、そのメニューで集めた段階を出す）
  // opts.bgm: BGM がオンか
  const showTitle = (best, zukanData = {}, opts = {}) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const compact = W < 720;

    // お店の外観（日よけと看板）。ロゴ画像があれば、看板のかわりに日よけの前に大きく出す
    let signBottom;
    let logo = null;
    let rays = null;
    let shopParts;
    if (logoTex) {
      drawShop(root, W, H);
      shopParts = root.children.length;
      logo = new PIXI.Sprite(logoTex);
      const lw = Math.min(W * 0.94, 600, H * 0.32 * (logoTex.width / logoTex.height));
      logo.anchor.set(0.5);
      logo.scale.set(lw / logoTex.width);
      const lh = lw * (logoTex.height / logoTex.width);
      logo.position.set(W / 2, awningH(H) * 0.25 + lh / 2);
      // ロゴの後ろでゆっくり回る光
      rays = sunburst(lw * 0.55, C.mustard);
      rays.position.set(logo.x, logo.y);
      root.addChild(rays, logo);
      signBottom = logo.y + lh / 2 - lh * 0.04; // 画像の下の余白のぶん少し詰める
    } else {
      signBottom = drawShop(root, W, H, { sign: "big" });
      shopParts = root.children.length;
    }
    // 遊び方を、起こる順に3つの手順で書く（左そろえのまとまりを画面の中央に置く）
    const lead = text(
      [
        "1．食材がフライパンに入った瞬間から、数え始める",
        `2．タイマーは${CONFIG.SHOW_ELAPSED_MS / 1000}秒で消える。あとは頭の中で数えつづける`,
        touch
          ? "3．目標の時間がたったと思ったら、フライパンをタップして取り出す"
          : `3．目標の時間がたったと思ったら、キー（${CONFIG.KEYS.join("・").toUpperCase()}）かクリックで取り出す`,
      ].join("\n"),
      compact ? 13 : 16, C.sub, { anchor: [0.5, 0], align: "left", wrap: W * 0.9, lineHeight: compact ? 20 : 25 },
    );
    lead.position.set(W / 2, signBottom + 10);
    root.addChild(lead);

    // 「メニューをえらんでね」の見出し（左右に線）
    const pickT = text("― メニューをえらんでね ―", compact ? 16 : 19, C.mustard, { pop: true, anchor: [0.5, 0] });
    pickT.position.set(W / 2, lead.y + lead.height + 12);
    root.addChild(pickT);

    // 5枚のカードを1列に並べる。スマホほど狭いときだけ2列にする
    const cols = W < 640 ? 2 : CONFIG.LEVELS.length;
    const gap = 14;
    const bw = Math.min(200, (W - 32 - (cols - 1) * gap) / cols);
    const top = pickT.y + pickT.height + 14;
    const gotOf = (lv) => CONFIG.ZUKAN_TIERS.filter((t) => zukanData[`${lv.id}-${t.stars}`]).map((t) => t.stars);
    // 1回作っていちばん高いカードを調べてから、その高さにそろえて作り直す
    const bh = Math.max(...CONFIG.LEVELS.map((lv) => {
      const k = levelCard(lv, bw, best[lv.id], gotOf(lv));
      k.c.destroy({ children: true });
      return k.h;
    }));
    const cards = CONFIG.LEVELS.map((lv) => levelCard(lv, bw, best[lv.id], gotOf(lv), bh));
    cards.forEach((k, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      // 最後の段は、カードの数に合わせて中央にそろえる
      const inRow = Math.min(cols, CONFIG.LEVELS.length - row * cols);
      const totalW = inRow * bw + (inRow - 1) * gap;
      // カードの高さがちがっても、上をそろえる
      k.c.position.set(W / 2 - totalW / 2 + bw / 2 + col * (bw + gap), top + row * (bh + gap) + k.h / 2);
      root.addChild(k.c);
    });

    // カードの段のすぐ下に、図鑑のボタンと操作の案内を置く
    const rows = Math.ceil(CONFIG.LEVELS.length / cols);
    const rowsBottom = top + rows * bh + (rows - 1) * gap;
    const zukan = button(touch ? "ハンバーガー図鑑" : "ハンバーガー図鑑 [Z]", 230, 44, { size: 16 });
    zukan.position.set(W / 2, rowsBottom + 14 + 22);
    root.addChild(zukan);
    // キーボードのある画面は操作の案内。指でさわる画面は、M キーのかわりに BGM のボタンを置く
    let bgm = null;
    let need;
    if (touch) {
      bgm = button(bgmLabel(opts.bgm !== false), 150, 36, { size: 14 });
      bgm.position.set(W / 2, zukan.y + 22 + 10 + 18);
      root.addChild(bgm);
      need = bgm.y + 18 + 12;
    } else {
      const hint = text(`キーボードの 1〜${CONFIG.LEVELS.length} でもメニューを選べます　／　M で BGM オン・オフ`, 13, C.sub, { anchor: [0.5, 0], align: "center", wrap: W - 32 });
      hint.position.set(W / 2, zukan.y + 22 + 8);
      root.addChild(hint);
      need = hint.y + hint.height + 10;
    }

    // 画面の高さに入りきらないときは、背景はそのままで中身だけ縮める
    if (need > H) {
      const body = new PIXI.Container();
      body.addChild(...root.children.slice(shopParts));
      const k = H / need;
      body.scale.set(k);
      body.position.set((W - W * k) / 2, 0);
      root.addChild(body);
    }

    // 動き: カードが順に下から跳ねて出る。マウスをのせたカードは持ち上がって、ハンバーガーがはずむ。
    // エクストラのカードは枠が炎の色で光り、火の粉が上がる。ロゴの後ろの光が回り、まわりがきらきらする
    const openAt = fxNow;
    const logoScale = logo ? logo.scale.x : 1;
    const items = [...cards.map((k) => k.c), zukan];
    const homes = items.map((b) => b.y);
    const lift = cards.map(() => 0);
    anims.push((now) => {
      items.forEach((b, i) => {
        const k = clamp01((now - openAt - 70 * i) / 380);
        const card = cards[i];
        if (card) {
          lift[i] += ((b.hover ? 1 : 0) - lift[i]) * 0.25;
          b.scale.set(1 + 0.06 * lift[i]);
          card.burger.y = card.by - (b.hover ? Math.abs(Math.sin(now * 0.012)) * 7 : 0);
          card.burger.rotation = b.hover ? Math.sin(now * 0.02) * 0.04 : 0;
          const extra = CONFIG.LEVELS[i].extra;
          card.glow.alpha = Math.max(lift[i], extra ? 0.45 + 0.35 * Math.sin(now * 0.005) : 0);
          if (extra && k >= 1 && Math.random() < 0.15) {
            const p = b.toGlobal(new PIXI.Point(rand(-bw / 2, bw / 2), card.h * rand(0.2, 1)));
            spawn("spark", p.x, p.y, { vx: rand(-15, 15), vy: rand(-90, -40), size: rand(1.5, 3), life: rand(500, 900), color: pick([0xff7a1f, 0xffd45a]) });
          }
        }
        b.y = homes[i] + 50 * (1 - backOut(k)) - 8 * (card ? lift[i] : 0);
        b.alpha = clamp01(k * 2);
      });
      if (rays) {
        rays.rotation = now * 0.00025;
        rays.alpha = 0.45 * clamp01((now - openAt) / 600);
      }
      // ロゴ: 開いたときにぽんと大きくなって出て、そのあとはゆっくり呼吸するように大きさが変わる
      if (logo) {
        const lk = clamp01((now - openAt) / 500);
        logo.scale.set(logoScale * (0.5 + 0.5 * backOut(lk)) * (1 + Math.sin(now * 0.0025) * 0.012));
        logo.rotation = Math.sin(now * 0.0016) * 0.01;
      }
      if (Math.random() < 0.25) {
        const src = logo || null;
        const sx = src ? src.width * 0.42 : Math.min(W * 0.32, 260);
        const p = src ? src.toGlobal(new PIXI.Point(0, 0)) : { x: W / 2, y: (awningH(H) + signBottom) / 2 };
        const sy = src ? src.height * 0.4 : (signBottom - awningH(H)) / 2;
        spawn("star", p.x + rand(-1, 1) * sx * (src ? src.parent.worldTransform.a : 1), p.y + rand(-1, 1) * sy, {
          vy: rand(-30, -10), vr: rand(-3, 3), size: rand(4, 9), life: rand(600, 1100), color: pick([C.mustard, 0xffffff, 0xffe08a]),
        });
      }
    });
    return { levels: cards.map((k) => k.c), zukan, bgm };
  };

  // ---- キッチン画面 ----
  // 戻り値: フライパンごとの、押せる部品
  const showKitchen = (round) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    const n = round.items.length;
    // お店の背景（壁・日よけ・看板）と注文票。カウンターはトレーの高さが決まってから描く
    const shop = new PIXI.Container();
    root.addChild(shop);
    const signBottom = drawShop(shop, W, H, { sign: "small" });
    const ticketW = 190;
    // 注文票は、広い画面では左上のレールに留める。狭い画面では看板の下に1行で出す
    let headBottom = signBottom;
    if (W >= 1000) drawTicket(shop, 24, awningH(H) + 26, ticketW, round);
    else headBottom = drawTicketStrip(shop, W / 2, signBottom + 4, round, W - 16);

    // 上の大きな表示（カウントダウン・経過時間）と説明文。看板（注文票）の下に順に積む
    const bigSize = Math.min(96, H * 0.12, W * 0.2);
    const big = text("", bigSize, C.text, { bold: true, anchor: [0.5, 0.5], mono: true });
    big.position.set(W / 2, headBottom + 6 + bigSize * 0.6);
    const msgSize = W < 480 ? 15 : H < 500 ? 16 : 18;
    const msg = text("", msgSize, C.sub, { anchor: [0.5, 0], align: "center", wrap: W - 32, lineHeight: msgSize * 1.4 });
    msg.position.set(W / 2, big.y + bigSize * 0.55);
    // 説明文は場面で変わるので、いちばん長いものが入る高さをとっておく
    // 指でさわる画面では「キーを押す」のかわりに「フライパンをタップ」と書く
    const act = touch ? "そのフライパンをタップして" : "そのキーを押して";
    const texts = {
      countdown: (round.level.extra
        ? "食材がフライパンに入った瞬間から数え始め。入る時刻はばらばら！\n"
        : "食材がフライパンに入った瞬間から数え始め\n") + `目標の時間がたったと思ったら、${act}取り出す`,
      waiting: "光っているフライパンは数え中。まだのものは、入る瞬間を見のがさないで！",
      hidden: `タイマーは消えました。頭の中で数えて、時間がたったと思ったら${touch ? "タップ" : "キーを押す"}！`,
    };
    let msgH = 0;
    for (const k in texts) { msg.text = texts[k]; msgH = Math.max(msgH, msg.height); }
    msg.text = "";
    const areaTop = msg.y + msgH + 8;

    // フライパンの並べ方。ふつうは横1列。縦長の狭い画面（スマホを縦に持ったとき）は2列にして、1つ1つを大きくする
    const cols = n >= 3 && W < 560 && H > W ? 2 : n;
    const rows = Math.ceil(n / cols);
    const slot = Math.min(260, (W - 40) / cols);
    // トレー：取り出した食材がここに飛んできて、ハンバーガーに積み上がる
    const plateW = Math.min(140, H * 0.14, W * 0.3);
    const plateArea = plateW * 1.15 + 8; // トレーの上に積むハンバーガーとトレーの高さ
    const above = (w) => w * 0.62; // フライパンの中心から上に使う高さ（上で待っている食材・「数え始め！」の文字）

    // 1つのフライパンと、その下の文字（食材名と目標時間 → 押すキー → いまやること）を作る
    const makePan = (it, i, pw, sw) => {
      const box = new PIXI.Container();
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

      // 食材名と目標時間。となりとぶつからないよう、入りきらなければ小さくする
      const label = text(`${it.name}  ${Clock.fmtTarget(it.target)}`, Math.max(14, pw * 0.11), C.text, { bold: true, anchor: [0.5, 0] });
      if (label.width > sw - 8) label.scale.set((sw - 8) / label.width);
      label.y = pw * 0.36;
      // 押すキー（指でさわる画面では出さない）
      const kc = touch ? 0 : Math.max(26, pw * 0.17);
      const cap = new PIXI.Container();
      const capBg = new PIXI.Graphics();
      const capText = text(CONFIG.KEYS[i].toUpperCase(), Math.max(1, kc * 0.55), C.text, { bold: true, anchor: [0.5, 0.5], mono: true });
      cap.addChild(capBg, capText);
      cap.visible = !touch;
      cap.y = label.y + label.height + 6 + kc / 2;
      const status = text("", Math.max(12, pw * 0.075), C.sub, { anchor: [0.5, 0], align: "center" });
      status.y = touch ? label.y + label.height + 4 : cap.y + kc / 2 + 6;
      // 取り出したあとの判定（「少し遅い」とズレ）。上の説明文とぶつからないよう、キーの下の status と入れかえて出す
      const result = text("", Math.max(13, pw * 0.09), C.text, { bold: true, anchor: [0.5, 0], align: "center", lineHeight: Math.max(13, pw * 0.09) * 1.25 });
      result.y = status.y;
      // 判定は2行になるので、その高さをとっておく
      const bottom = status.y + Math.max(status.style.fontSize * 1.4, result.style.lineHeight * 2);
      box.addChild(frame, ring, fire, pan, food, steam, label, cap, status, result, burst);
      box.eventMode = "static";
      box.cursor = "pointer";
      return { box, food, fire, steam, frame, ring, burst, capBg, capText, kc, status, result, bottom, sw, item: it, state: null, revealed: false, plated: false, w: pw };
    };

    // フライパンの大きさ: 横幅で決めて、画面の高さに入りきらなければ小さくする
    // 2列のときは、右のフライパンの取っ手が画面からはみ出さないよう少し小さめにする
    let pw = slot * (cols < n ? 0.72 : 0.78);
    let pans;
    let rowH;
    let sw; // 1つのフライパンの区画の幅（フライパンが小さくなったら、区画もつめる）
    for (let tries = 0; ; tries++) {
      sw = Math.min(slot, pw / 0.7);
      pans = round.items.map((it, i) => makePan(it, i, pw, sw));
      const bottom = Math.max(...pans.map((p) => p.bottom));
      rowH = above(pw) + bottom + (rows > 1 ? 6 : 0);
      const avail = H - plateArea - areaTop;
      if (rows * rowH <= avail || tries >= 4 || pw <= 50) break;
      pans.forEach((p) => p.box.destroy({ children: true }));
      pw = Math.max(50, pw * Math.max(0.6, avail / (rows * rowH)));
    }

    // 余った高さは、フライパンとトレーのあいだに少しだけ分ける（フライパンを上寄りに）
    const blockH = rows * rowH;
    const spare = Math.max(0, H - plateArea - areaTop - blockH);
    const top0 = areaTop + Math.min(spare * 0.35, 40);

    // コンロ台（段ごと）
    const stove = new PIXI.Graphics();
    root.addChild(stove, big, msg);
    pans.forEach((p, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const inRow = Math.min(cols, n - r * cols);
      const x = W / 2 - (sw * inRow) / 2 + sw * (c + 0.5);
      const y = top0 + r * rowH + above(pw);
      p.box.position.set(x - pw * 0.1, y); // 取っ手のぶん左へ
      // 押せる範囲は、そのフライパンの区画いっぱい（となりと重ならないようにする）
      p.box.hitArea = new PIXI.Rectangle(-sw / 2 + pw * 0.1, -above(pw), sw, above(pw) + p.bottom);
      if (c === 0) stove.roundRect(W / 2 - (sw * inRow) / 2 - 10, y - pw * 0.55, sw * inRow + 20, pw * 1.05, 24).fill(C.stove);
      root.addChild(p.box);
    });

    const labelsBottom = top0 + (rows - 1) * rowH + above(pw) + Math.max(...pans.map((p) => p.bottom));
    const plateY = Math.min(H - plateW * 0.2, labelsBottom + plateW * 0.95 + 8);
    // カウンター（トレーがのる）。お店の背景の入れ物の中で、看板より奥に描く
    const counter = new PIXI.Graphics();
    drawCounter(counter, W, H, plateY - plateW * 0.12);
    shop.addChildAt(counter, 1);
    // できあがりのときにトレーの後ろで回る光
    const rays = sunburst(Math.min(W, H) * 0.45, C.mustard);
    rays.position.set(W / 2, plateY - plateW * 0.3);
    rays.alpha = 0;
    root.addChildAt(rays, 1); // お店の背景のすぐ手前（コンロ台やフライパンより奥）
    const plate = new PIXI.Graphics();
    drawBurger(plate, W / 2, plateY, plateW, []);
    // できあがりで少し手前にせり出すので、トレーの中心を基準に拡大できるようにする
    plate.pivot.set(W / 2, plateY);
    plate.position.set(W / 2, plateY);
    root.addChild(plate);

    // 飛んでいる食材がお皿や文字の上を通るように、フライパンより手前に描く
    const flying = new PIXI.Container();
    root.addChild(flying);

    K = { round, big, msg, texts, pans, plate, rays, plateX: W / 2, plateY, plateW, flying, bigAt: -1e9, lastCount: null, landAt: -1e9 };
    return pans.map((p) => p.box);
  };

  // 取り出した瞬間の演出。ズレが小さいほど派手にする
  const takeOutFx = (p, it, v) => {
    const x = p.box.x + p.w * 0.1;
    const y = p.box.y;
    const w = p.w;
    const err = Math.abs(it.error);
    const size = Math.max(24, w * 0.19);
    const ty = y - w * 0.62;
    if (it.auto) {
      burst("smoke", x, y - w * 0.05, 18, { speed: 90, dir: -Math.PI / 2, spread: 1.6, grav: -60, size: w * 0.1, grow: 2.5, color: 0x1c1c1c, alpha: 0.75, life: 1500 });
      popText("取り出し忘れ！", x, ty, { color: C.late, size: size * 0.8, dur: 1300 });
      shakeScreen(10, 400);
    } else if (v.type === "perfect") {
      burst("star", x, y, 24, { speed: 520, grav: 600, drag: 1, size: 11, life: 1100, colors: [C.mustard, 0xffffff, 0xffe08a] });
      spawn("ring", x, y, { size: w * 0.2, grow: w * 0.8, color: C.mustard, life: 500, width: 8 });
      spawn("ring", x, y, { size: w * 0.1, grow: w * 0.6, color: 0xffffff, life: 450, width: 5, delay: 100 });
      popText("PERFECT!!", x, ty, { color: C.mustard, size: size * 1.15, dur: 1200 });
      shakeScreen(7, 250);
      flashScreen(C.mustard, 0.22, 220);
    } else if (err < CONFIG.FX.GREAT_MS) {
      burst("star", x, y, 12, { speed: 380, grav: 600, drag: 1, size: 8, life: 900, colors: [C.perfect, 0xffffff] });
      spawn("ring", x, y, { size: w * 0.15, grow: w * 0.5, color: C.perfect, life: 420, width: 6 });
      popText("GREAT!", x, ty, { color: C.perfect, size, dur: 1000 });
      shakeScreen(3, 150);
    } else if (err < CONFIG.FX.GOOD_MS) {
      const col = VERDICT_COLOR[v.type];
      burst("spark", x, y, 12, { speed: 260, grav: 500, size: 4, life: 700, colors: [col, 0xffffff] });
      popText("GOOD", x, ty, { color: col, size: size * 0.85, dur: 900 });
    } else if (it.error < 0) {
      // 早すぎ：白っぽい湯気がふわっと
      burst("smoke", x, y - w * 0.05, 8, { speed: 60, spread: 1.4, grav: -40, size: w * 0.07, grow: 1.8, color: 0xf0e8d8, alpha: 0.45, life: 1100 });
      popText("生焼け…", x, ty, { color: C.early, size: size * 0.85, dur: 1000 });
    } else {
      // 遅すぎ：黒い煙と火の粉
      burst("smoke", x, y - w * 0.05, 14, { speed: 80, spread: 1.4, grav: -50, size: w * 0.09, grow: 2.2, color: 0x222222, alpha: 0.7, life: 1300 });
      burst("spark", x, y, 14, { speed: 300, grav: 400, size: 3, life: 700, colors: [0xff7a1f, 0xffd45a] });
      popText("焦げた！", x, ty, { color: C.late, size: size * 0.9, dur: 1100 });
      shakeScreen(6, 300);
    }
  };

  // 毎フレーム呼ぶ
  const updateKitchen = (round, now) => {
    if (!K || K.round !== round) return;
    fxNow = now;
    const phase = Clock.phase(round, now);
    const el = Clock.elapsed(round, now);

    // 上の大きな表示
    if (phase === "countdown") {
      const n = Math.ceil(-el / 1000);
      if (n !== K.lastCount) { K.lastCount = n; K.bigAt = now; }
      K.big.text = String(n);
      K.msg.text = K.texts.countdown;
    } else if (phase === "cooking") {
      // 焼き始めの合図：画面が光ってゆれる
      if (!K.started) {
        K.started = true;
        K.bigAt = now;
        flashScreen(0xffffff, 0.35, 260);
        shakeScreen(7, 280);
      }
      const waiting = round.items.some((it) => it.removedAt === null && Clock.itemElapsed(round, it, now) < 0);
      if (el < CONFIG.SHOW_ELAPSED_MS) {
        K.big.text = (el / 1000).toFixed(2);
        K.msg.text = "数え始め！";
      } else {
        K.big.text = "?.??";
        K.msg.text = waiting ? K.texts.waiting : K.texts.hidden;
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
        K.bigAt = now;
        // 左右から紙吹雪を打ち上げる
        const { width: W, height: H } = app.screen;
        confetti(0, H * 0.95, 70, -Math.PI / 3);
        confetti(W, H * 0.95, 70, (-Math.PI * 2) / 3);
        flashScreen(0xffffff, 0.25, 250);
        shakeScreen(5, 250);
      }
      // トレーの後ろで光が回る
      K.rays.alpha = clamp01((now - round.finishedAt) / 400);
      K.rays.rotation = now * 0.0006;
    }
    // 上の大きな表示は、数字が変わった瞬間・合図・できあがりで、ぽんと大きくなる
    const bk = clamp01((now - K.bigAt) / (K.called ? 450 : 260));
    K.big.scale.set(K.called ? 0.3 + 0.7 * backOut(bk) : 1 + 0.7 * (1 - bk) ** 2);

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

      // 火がついた瞬間に火花が上がる。焼いている間は、火の粉と油がランダムにはねる
      // （どのフライパンも同じ確率で、決まったリズムはないので、数えるヒントにはならない）
      const gx = p.box.x;
      const gy = p.box.y;
      if (ie >= 0 && !p.lit && it.removedAt === null) {
        p.lit = true;
        burst("spark", gx, gy + w * 0.28, 18, { speed: 280, dir: -Math.PI / 2, spread: 1.8, grav: 450, size: 3.5, life: 650, colors: [0xffd45a, 0xff7a1f, 0xffffff] });
        if (it.drop > 0) burst("spark", gx, gy, 10, { speed: 240, dir: -Math.PI / 2, spread: 2.2, grav: 900, size: 2.5, life: 500, color: 0xfff6d0 });
      }
      if (flame > 0.5 && it.removedAt === null) {
        if (Math.random() < 0.2) {
          spawn("spark", gx + rand(-0.33, 0.33) * w, gy + w * 0.26, { vx: rand(-20, 20), vy: rand(-130, -60), grav: -20, size: rand(1.5, 2.8), life: rand(500, 900), color: pick([0xff7a1f, 0xffd45a, 0xff5a1f]) });
        }
        if (Math.random() < 0.06) {
          spawn("spark", gx + rand(-0.2, 0.2) * w, gy, { vx: rand(-90, 90), vy: rand(-280, -170), grav: 1000, size: 2, life: 500, color: 0xfff6d0 });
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
        const act = touch ? "タップ" : key;
        p.status.text = state === "wait" ? "まだ数えない"
          : state === "count" ? (w >= 170 ? `${Clock.fmtTarget(it.target)}たったと思ったら ${act}${touch ? "" : " を押す"}` : `${Clock.fmtTarget(it.target)}たったら ${act}`)
          : "";
        p.status.style.fill = state === "count" ? C.text : C.sub;
        fitWidth(p.status, p.sw - 6);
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
        fitWidth(p.result, p.sw - 6);
        takeOutFx(p, it, v);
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
          // トレーに着地：ぽよんとつぶれて、くずが飛ぶ
          K.landAt = now;
          burst("spark", K.plateX, K.plateY - K.plateW * 0.3, 10, { speed: 220, spread: 2.4, grav: 700, size: 3, life: 500, colors: [C.mustard, 0xffffff] });
        }
      }
    }

    // トレー: 着地でつぶれて戻る。できあがりでは少し手前にせり出して提供される
    const done = phase === "done" ? Math.sin((Math.PI / 2) * clamp01((now - round.finishedAt) / 350)) : 0;
    const lk = clamp01((now - K.landAt) / 280);
    const sq = lk < 1 ? Math.sin(Math.PI * lk) * 0.16 * (1 - lk * 0.5) : 0;
    K.plate.scale.set((1 + 0.15 * done) * (1 + sq), (1 + 0.15 * done) * (1 - sq));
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

    const back = button(touch ? "タイトルへ" : "タイトルへ [Esc]", 200, 46, { size: 16 });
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
  // 結果発表の流れ（結果画面を開いてからのミリ秒）。音を合わせられるように main.js からも使う
  const resultTimeline = (stars) => {
    const F = CONFIG.FX;
    const fanfare = F.RESULT_STARS_MS + stars * F.RESULT_STAR_STEP_MS + 150;
    return { stamp: F.RESULT_STAMP_MS, best: F.RESULT_STAMP_MS + 400, stars: F.RESULT_STARS_MS, step: F.RESULT_STAR_STEP_MS, fanfare, zukan: fanfare + 500 };
  };

  // 戻り値: { retry, back } ボタン
  // at: 結果画面を最初に開いた時刻（この時刻から発表の演出が進む。描き直しても最初からにはならない）
  const showResult = (round, sum, best, isNewBest, zukanNew, at = -1e9) => {
    const root = clearScene();
    const { width: W, height: H } = app.screen;
    // 広い画面と、スマホを横に持ったときは左右2列。縦長の画面は上から順に
    const wide = W >= 900 || (W >= 640 && W > H * 1.3);
    const colW = wide ? W / 2 : W;

    const signBottom = drawShop(root, W, H, { sign: "small" });
    const shopParts = root.children.length; // ここまでがお店の背景（あとで中身だけ縮めるときに使う）

    // 左：レシート（称号・点数・ひとこと）と、トレーにのったハンバーガー
    let leftBottom;
    const rc = {}; // レシートの部品
    const rv = {}; // お客さんの部品
    let burger = null; // トレーのハンバーガー { g, x, y, w }
    if (wide) {
      const rw = Math.min(320, colW - 60);
      const receiptBottom = drawReceipt(root, colW / 2, signBottom + 16, rw, round, sum, best, isNewBest, zukanNew, rc);
      // お客さんの感想は、レシートのすぐ下
      const vw = Math.min(400, colW - 60);
      const reviewBottom = drawReview(root, colW / 2 - vw / 2, receiptBottom + 6, vw, sum.review, rv);
      const bw = Math.min(150, (H - reviewBottom - 30) / 1.2);
      if (bw >= 50) {
        const g = new PIXI.Graphics();
        drawBurger(g, colW / 2, reviewBottom + bw * 1.05 + 6, bw, sum.items);
        root.addChild(g);
        burger = { g, x: colW / 2, y: reviewBottom + bw * 1.05 + 6, w: bw };
      }
      leftBottom = reviewBottom;
    } else {
      // 狭い画面：左にレシート、右にハンバーガーを並べる
      const rw = Math.min(260, W * 0.58);
      const top = signBottom + 12;
      const receiptBottom = drawReceipt(root, 16 + rw / 2, top, rw, round, sum, best, isNewBest, zukanNew, rc);
      const ax = 16 + rw + 8;
      const aw = W - ax - 16;
      const bw = Math.min(90, aw / 2);
      const g = new PIXI.Graphics();
      drawBurger(g, ax + aw / 2, (top + receiptBottom) / 2 + bw * 0.5, bw, sum.items);
      root.addChild(g);
      burger = { g, x: ax + aw / 2, y: (top + receiptBottom) / 2 + bw * 0.5, w: bw };
      // お客さんの感想は、レシートとハンバーガーの下に横いっぱい
      leftBottom = drawReview(root, 16, receiptBottom + 4, W - 32, sum.review, rv);
    }

    // 右：時間の線（目標と、実際に取り出した時刻）。発表のときに横から出せるよう、1つの入れ物にまとめる
    const chartC = new PIXI.Container();
    root.addChild(chartC);
    const x0 = wide ? W / 2 + 20 : 20;
    const cw = (wide ? W / 2 : W) - 60;
    let y = wide ? Math.max(H * 0.12, signBottom + 20) : leftBottom + 16;
    const head = text("目標と、取り出した瞬間のズレ", 18, C.text, { bold: true });
    head.position.set(x0, y);
    chartC.addChild(head);
    y += 40;

    // 横軸は焼き始めの合図からの時間。各食材の線は、フライパンに入れた時刻（drop）から始まる
    const maxT = Math.max(...sum.items.map((it) => it.drop + Math.max(it.target, it.target + it.error))) + 1000;
    // 左の名前の欄は、いちばん長い名前（「焼きパイナップル 4秒」など）が入る幅にする
    const names = sum.items.map((it) => text(`${it.name}  ${Clock.fmtTarget(it.target)}`, 15, C.text, { bold: true, anchor: [0, 0.5] }));
    const labelW = Math.max(110, ...names.map((t) => t.width + 14));
    const sx = (ms) => x0 + labelW + ((cw - labelW) * ms) / maxT;
    const chart = new PIXI.Graphics();
    chartC.addChild(chart);
    // 目盛り（1秒ごと）
    const rowH = wide ? 56 : 50;
    const rowsH = sum.items.length * rowH;
    for (let s = 0; s * 1000 <= maxT; s++) {
      const gx = sx(s * 1000);
      chart.moveTo(gx, y - 4).lineTo(gx, y + rowsH).stroke({ width: 1, color: 0xffffff, alpha: s % 5 === 0 ? 0.25 : 0.08 });
      if (s % (maxT > 10000 ? 2 : 1) === 0) {
        const tl = text(`${s}`, 11, C.sub, { anchor: [0.5, 0], mono: true });
        tl.position.set(gx, y + rowsH + 4);
        chartC.addChild(tl);
      }
    }
    const unit = text("秒（合図から）", 11, C.sub, { anchor: [1, 0] });
    unit.position.set(x0 + labelW - 8, y + rowsH + 4);
    chartC.addChild(unit);

    sum.items.forEach((it, i) => {
      const ry = y + i * rowH + 22;
      const name = names[i];
      name.position.set(x0, ry - 7);
      const pts = text(`${it.score}点`, 12, C.sub, { anchor: [0, 0.5] });
      pts.position.set(x0, ry + 11);
      chartC.addChild(name, pts);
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
      chartC.addChild(gl);
      // 取り出した瞬間の丸と、ズレの秒数
      chart.circle(sx(end), ry, 7).fill(col).stroke({ width: 2, color: C.bg });
      const e = text(Clock.fmtSigned(it.error), 12, col, { anchor: [0.5, 1], mono: true, bold: true });
      e.position.set(sx(end), ry - 11);
      chartC.addChild(e);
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
      chartC.addChild(t);
      lx += itemW;
    }
    y += 34;

    const notes = text(`${sum.habit}\n${sum.scale}`, 14, C.text, { wrap: cw, lineHeight: 22 });
    notes.position.set(x0, y);
    chartC.addChild(notes);
    y += notes.height + 22;

    const bw2 = Math.min(190, (W - 60) / 2);
    const retry = button(touch ? "もう一度" : "もう一度 [Enter]", bw2, 50, { primary: true, size: bw2 < 180 ? 15 : 17 });
    const back = button(touch ? "レベル選択" : "レベル選択 [Esc]", bw2, 50, { size: bw2 < 180 ? 15 : 17 });
    // 広い画面では下のほうにそろえる。ただしグラフや説明文の上には重ねない（入りきらなければ、あとで全体を縮める）
    const btnY = wide ? Math.max(y + 25, Math.min(H - 40, H * 0.8)) : y + 25;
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

    resultFx({ at, sum, isNewBest, zukanNew, rc, rv, burger, chartC, buttons: [retry, back] });
    return { retry, back };
  };

  // 結果発表の演出。ドラムロールのあいだ点数が回り → 称号をドン！ → 星を1つずつ → 星の数に合わせたお祝い
  const resultFx = ({ at, sum, isNewBest, zukanNew, rc, rv, burger, chartC, buttons }) => {
    const stars = sum.review.stars;
    const T = resultTimeline(stars);
    const { width: W, height: H } = app.screen;
    const fired = new Set();
    // 時刻 t を過ぎた最初のフレームだけ true。描き直しで開き直したとき（かなり前に過ぎている）は鳴らさない
    const once = (name, e, t) => {
      if (e < t || fired.has(name)) return false;
      fired.add(name);
      return e - t < 400;
    };
    const gpos = (obj, dx = 0, dy = 0) => obj.toGlobal(new PIXI.Point(dx, dy));
    const avg = Math.round(sum.avg);
    const receiptY = rc.c.y;
    const starW = rv.stars.width / 5;
    const fullStars = rv.stars.text;
    let lastScore = null;
    let lastStars = null;
    let nextFirework = 0;
    // 称号・ベスト・図鑑の行は、まん中を中心に大きさを変えられるようにする
    for (const t of [rc.title, rc.best, rc.zukan]) {
      if (!t) continue;
      t.anchor.set(0.5, 0.5);
      t.y += t.height / 2;
    }

    // 星4つ以上: ハンバーガーの後ろで光が回る
    let rays = null;
    if (burger && stars >= 4) {
      rays = sunburst(burger.w * 1.6, stars === 5 ? C.mustard : 0xffffff);
      rays.position.set(burger.x, burger.y - burger.w * 0.35);
      // レシートやお客さんより奥に置く
      const parent = burger.g.parent;
      parent.addChildAt(rays, Math.min(parent.getChildIndex(burger.g), parent.getChildIndex(rc.c)));
    }
    // 星1つ: お客さんの上に雨雲
    let cloud = null;
    if (stars === 1) {
      cloud = new PIXI.Graphics();
      const cx = rv.fx;
      const cy = rv.fy - rv.r * 1.9;
      [[-0.9, 0.1, 0.55], [-0.3, -0.2, 0.7], [0.4, -0.1, 0.6], [0.95, 0.15, 0.45]].forEach(([dx, dy, k]) => cloud.circle(cx + dx * rv.r, cy + dy * rv.r, k * rv.r));
      cloud.fill(0x5a5a66);
      rv.c.parent.addChild(cloud);
    }

    anims.push((now) => {
      const e = now - at;
      // レシートが上から印刷されて出てくる
      const rk = clamp01(e / 450);
      rc.c.y = receiptY - 70 * (1 - easeOut(rk));
      rc.c.alpha = clamp01(rk * 3);
      // ハンバーガーが上から落ちて、はずむ
      if (burger) {
        const bk = clamp01((e - 250) / 650);
        burger.g.y = -160 * (1 - bounceOut(bk));
        burger.g.alpha = bk > 0 ? 1 : 0;
      }
      // グラフは横からすべりこむ
      const ck = clamp01((e - 350) / 500);
      chartC.alpha = ck;
      chartC.x = 40 * (1 - easeOut(ck));
      buttons.forEach((b) => { b.alpha = clamp01((e - 700) / 300); });

      // ドラムロールのあいだ、点数がくるくる上がる → 称号をドン！
      const score = e < T.stamp ? Math.round(avg * easeOut(clamp01((e - 200) / (T.stamp - 250)))) : avg;
      if (score !== lastScore) { lastScore = score; rc.score.text = `平均 ${score} 点`; }
      const sk = clamp01((e - T.stamp) / 260);
      rc.title.alpha = sk > 0 ? 1 : 0;
      rc.title.scale.set(e < T.stamp ? 1 : 3 - 2 * backOut(sk));
      if (once("stamp", e, T.stamp)) {
        const p = gpos(rc.title);
        burst("star", p.x, p.y, 26, { speed: 520, grav: 500, drag: 1, size: 10, life: 1000, colors: [C.mustard, C.ketchup, 0xffffff] });
        spawn("ring", p.x, p.y, { size: 20, grow: 160, color: C.mustard, life: 500, width: 8 });
        shakeScreen(12, 380);
        flashScreen(0xffffff, 0.3, 220);
      }
      // ベスト更新
      if (rc.best) {
        const nk = clamp01((e - T.best) / 250);
        rc.best.alpha = nk > 0 ? 1 : 0;
        rc.best.scale.set(isNewBest ? 0.4 + 0.6 * backOut(nk) : 1);
        if (isNewBest && once("best", e, T.best)) {
          const p = gpos(rc.best);
          burst("star", p.x, p.y, 14, { speed: 300, grav: 400, size: 7, life: 800, colors: [C.ketchup, C.mustard] });
          popText("NEW RECORD!", p.x, p.y - 20, { color: C.ketchup, stroke: 0xffffff, size: 30, dur: 1500 });
        }
      }

      // お客さんがぽんと出て、星を1つずつつける
      const vk = clamp01((e - (T.stars - 300)) / 280);
      rv.c.alpha = vk > 0 ? 1 : 0;
      rv.c.scale.set(0.5 + 0.5 * backOut(vk));
      const n = e < T.stars ? 0 : Math.min(stars, Math.floor((e - T.stars) / T.step) + 1);
      if (n !== lastStars) {
        lastStars = n;
        rv.stars.text = n >= stars ? fullStars : "★".repeat(n) + "☆".repeat(5 - n);
      }
      for (let i = 0; i < stars; i++) {
        if (once(`star${i}`, e, T.stars + i * T.step)) {
          const p = gpos(rv.stars, starW * (i + 0.5), rv.stars.height / 2);
          burst("star", p.x, p.y, 8, { speed: 200, grav: 300, size: 6, life: 600, colors: [C.mustard, 0xffffff] });
        }
      }

      // 星の数に合わせたお祝い
      if (once("fanfare", e, T.fanfare)) {
        const p = gpos(rv.c, rv.fx, rv.fy - rv.r * 1.6);
        popText(CONFIG.FX.REACTIONS[stars], p.x + 40, p.y, {
          color: stars >= 4 ? C.mustard : stars === 1 ? 0x9a9aa8 : C.text, size: stars >= 4 ? 34 : 26, dur: 1600, rise: stars === 1 ? -20 : 36,
        });
        if (stars >= 4) {
          confetti(0, H, stars === 5 ? 100 : 60, -Math.PI / 3);
          confetti(W, H, stars === 5 ? 100 : 60, (-Math.PI * 2) / 3);
          flashScreen(stars === 5 ? C.mustard : 0xffffff, 0.25, 300);
          shakeScreen(stars === 5 ? 9 : 5, 300);
        } else if (stars === 3) {
          confetti(W / 2, H * 0.15, 45, Math.PI / 2, { spread: 2.6, speed: 500 });
        } else if (stars === 2) {
          burst("spark", p.x, p.y, 10, { speed: 160, size: 3, life: 700, color: 0xffffff });
        }
      }
      if (e >= T.fanfare) {
        // 星5つ: 花火が上がりつづける / 星4つ: 紙吹雪が降りつづける
        if (stars === 5 && now >= nextFirework) {
          nextFirework = now + rand(300, 650);
          firework(rand(W * 0.1, W * 0.9), rand(H * 0.12, H * 0.5), pick([C.mustard, C.ketchup, 0x42a5f5, 0x4caf50, 0xff8fb1]));
        }
        if (stars >= 4 && Math.random() < (stars === 5 ? 0.6 : 0.35)) {
          spawn("confetti", rand(0, W), -10, { vx: rand(-40, 40), vy: rand(60, 140), grav: 30, vr: rand(-6, 6), size: rand(8, 12), life: 6000, color: pick(CONFIG.FX.CONFETTI) });
        }
        // 星1つ: 雨雲から雨がふる
        if (cloud && Math.random() < 0.5) {
          const p = gpos(cloud, rv.fx + rand(-1, 1) * rv.r, rv.fy - rv.r * 1.6);
          spawn("rain", p.x, p.y, { vx: -20, vy: 380, life: 260, color: 0x8fb4ff, alpha: 0.8 });
        }
      }
      if (rays) {
        rays.alpha = clamp01((e - T.fanfare) / 500);
        rays.rotation = now * 0.0005;
      }
      if (cloud) {
        cloud.alpha = clamp01((e - T.fanfare) / 400);
        cloud.x = Math.sin(now * 0.002) * 3;
      }
      // 図鑑に新しくのった
      if (rc.zukan) {
        const zk = clamp01((e - T.zukan) / 250);
        rc.zukan.alpha = zk > 0 ? 1 : 0;
        rc.zukan.scale.set(0.4 + 0.6 * backOut(zk));
        if (once("zukan", e, T.zukan)) {
          const p = gpos(rc.zukan);
          burst("star", p.x, p.y, 18, { speed: 280, grav: 200, size: 7, life: 1000, colors: CONFIG.FX.CONFETTI });
          popText("図鑑に登録！", p.x, p.y - 24, { color: C.mustard, size: 28, dur: 1500 });
        }
      }
    });
    // 最初のフレームから正しい見た目にする
    anims[anims.length - 1](fxNow);
  };

  return { init, tick, bgmLabel, showTitle, showKitchen, updateKitchen, showResult, showZukan, resultTimeline };
})();
