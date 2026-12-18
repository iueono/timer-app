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
    await Promise.all(['16px "Zen Kaku Gothic New"', '16px "Chivo Mono"', '16px "Mochiy Pop One"'].map((f) => document.fonts.load(f)));
  } catch (e) { /* 標準のフォントで続ける */ }
  Draw.init(app);

  // ---- いまの時刻 ----
  // performance.now() はページを開いた瞬間からのミリ秒で、OS の時計が変わってもずれない。
  // キー・クリックの event.timeStamp も同じ基準なので、押した瞬間の時刻として使う。
  const now = () => performance.now();
  const inputTime = (e) => {
    const ts = e && typeof e.timeStamp === "number" ? e.timeStamp : NaN;
    const t = now();
    // まれに別の基準の値が入るブラウザがあるので、1秒以上離れていたら処理した時刻を使う
    return Number.isFinite(ts) && ts > 0 && Math.abs(t - ts) < 1000 ? ts : t;
  };

  // ---- ベストスコア ----
  const loadBest = () => {
    try { return JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY)) || {}; } catch (e) { return {}; }
  };
  const saveBest = (best) => {
    try { localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(best)); } catch (e) { /* 保存できなくても遊べる */ }
  };
  let best = loadBest();

  // ---- ハンバーガー図鑑の記録 ----
  // { "レベルid-星の数": { count: 作った回数, bestScore, bestRank: 称号, bestErrors: { 食材: ズレ[ミリ秒] } } }
  const loadZukan = () => {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(CONFIG.ZUKAN_KEY)) || {}; } catch (e) { return {}; }
    // 前の形の記録（レベルごとに1つ・段階の分け方が違う）は、ベストの点数から今の段階に入れ直す。
    // 同じ段階に重なったら、回数は足し、ベストはよいほうを残す
    const z = {};
    for (const [key, entry] of Object.entries(saved)) {
      const k = `${key.split("-")[0]}-${Clock.tierOf(entry.bestScore)}`;
      const old = z[k];
      if (!old) z[k] = entry;
      else z[k] = { ...(entry.bestScore > old.bestScore ? entry : old), count: old.count + entry.count };
    }
    return z;
  };
  const saveZukan = (z) => {
    try { localStorage.setItem(CONFIG.ZUKAN_KEY, JSON.stringify(z)); } catch (e) { /* 保存できなくても遊べる */ }
  };
  let zukan = loadZukan();
  // 1回作るごとに、その段階（星1〜3）の図鑑を更新する。ベストを更新したら、そのときの焼き加減も残す。
  // 戻り値: 図鑑に新しくのったら true
  const recordZukan = (level, sum, score) => {
    const key = `${level.id}-${sum.tier}`;
    const isNew = !zukan[key];
    const prev = zukan[key] || { count: 0, bestScore: -1 };
    const entry = { ...prev, count: prev.count + 1 };
    if (score > prev.bestScore) {
      entry.bestScore = score;
      entry.bestRank = sum.rank.title;
      entry.bestErrors = Object.fromEntries(sum.items.map((it) => [it.key, Math.round(it.error)]));
    }
    zukan = { ...zukan, [key]: entry };
    saveZukan(zukan);
    return isNew;
  };

  // ---- 音 ----
  let audioCtx = null;
  const ensureAudio = () => {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
  };
  // at: 鳴らしたい時刻（performance.now() の基準）。音が耳に届くまでの遅れ（outputLatency）のぶん早めに予約する
  const beep = (freq, dur, at = now(), vol = 0.3) => {
    if (!audioCtx) return;
    const latency = audioCtx.outputLatency || audioCtx.baseLatency || 0;
    const t = Math.max(audioCtx.currentTime, audioCtx.currentTime + (at - now()) / 1000 - latency);
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + dur + 0.05);
  };

  // ---- 画面の状態 ----
  const S = { scene: "title", level: null, round: null, sum: null, isNewBest: false, called: null };

  const showTitle = () => {
    S.scene = "title";
    const { levels, zukan: zukanBtn } = Draw.showTitle(best);
    levels.forEach((btn, i) => btn.on("pointertap", () => startLevel(CONFIG.LEVELS[i])));
    zukanBtn.on("pointertap", showZukan);
  };

  const showZukan = () => {
    S.scene = "zukan";
    Draw.showZukan(zukan).back.on("pointertap", showTitle);
  };

  const bindKitchen = () => {
    Draw.showKitchen(S.round).forEach((box, i) => box.on("pointerdown", (e) => takeOut(i, inputTime(e.nativeEvent || e))));
  };

  const startLevel = (level) => {
    ensureAudio();
    const startAt = now() + CONFIG.COUNTDOWN_MS;
    S.scene = "kitchen";
    S.level = level;
    S.round = Clock.newRound(level, startAt);
    // カウントダウンの音（3・2・1 と、焼き始めの合図）
    for (let k = 3; k >= 1; k--) beep(CONFIG.BEEP_COUNT_HZ, 0.12, startAt - k * 1000);
    beep(CONFIG.BEEP_START_HZ, 0.4, startAt, 0.35);
    // エクストラ：あとから食材をフライパンに入れる音
    for (const it of level.items) if (it.drop) beep(CONFIG.BEEP_DROP_HZ, 0.15, startAt + it.drop, 0.3);
    bindKitchen();
  };

  const takeOut = (index, t) => {
    if (S.scene !== "kitchen") return;
    if (Clock.remove(S.round, index, t)) beep(CONFIG.POP_HZ, 0.15);
  };

  const showResult = () => {
    S.scene = "result";
    if (!S.sum) {
      S.sum = Clock.summary(S.round);
      const score = Math.round(S.sum.avg);
      const prev = best[S.level.id];
      S.isNewBest = prev === undefined || score > prev;
      if (S.isNewBest) {
        best = { ...best, [S.level.id]: score };
        saveBest(best);
      }
      // 図鑑に新しくのったら、その星の数をレシートに出す
      S.zukanNew = recordZukan(S.level, S.sum, score) ? S.sum.tier : null;
      [523, 659, 784].forEach((f, i) => beep(f, 0.25, now() + i * 120, 0.2));
    }
    const { retry, back } = Draw.showResult(S.round, S.sum, best[S.level.id], S.isNewBest, S.zukanNew);
    retry.on("pointertap", () => { S.sum = null; startLevel(S.level); });
    back.on("pointertap", () => { S.sum = null; showTitle(); });
  };

  // ---- キーボード ----
  window.addEventListener("keydown", (e) => {
    if (e.repeat) return;
    const k = e.key.toLowerCase();
    if (S.scene === "title") {
      const n = Number(k);
      if (n >= 1 && n <= CONFIG.LEVELS.length) startLevel(CONFIG.LEVELS[n - 1]);
      if (k === "z") showZukan();
    } else if (S.scene === "zukan") {
      if (k === "escape") showTitle();
    } else if (S.scene === "kitchen") {
      const i = CONFIG.KEYS.indexOf(k);
      if (i >= 0 && i < S.round.items.length) takeOut(i, inputTime(e));
      if (k === "escape") showTitle();
    } else if (S.scene === "result") {
      if (k === "enter") { S.sum = null; startLevel(S.level); }
      if (k === "escape") { S.sum = null; showTitle(); }
    }
  });

  // ---- 画面の大きさが変わったら描き直す ----
  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (S.scene === "title") showTitle();
      else if (S.scene === "zukan") showZukan();
      else if (S.scene === "kitchen") bindKitchen();
      else showResult();
    }, 150);
  });

  // ---- くり返し処理（1秒に約60回） ----
  app.ticker.add(() => {
    if (S.scene !== "kitchen") return;
    const t = now();
    if (Clock.autoBurn(S.round, t).length) beep(220, 0.3);
    // 全部そろったら、お店の呼び出し音（ピン・ポーン）を1回だけ鳴らす
    if (Clock.phase(S.round, t) === "done" && S.called !== S.round) {
      S.called = S.round;
      CONFIG.BELL_HZ.forEach((f, i) => beep(f, 0.5, t + i * 280, 0.22));
    }
    Draw.updateKitchen(S.round, t);
    if (Clock.phase(S.round, t) === "done" && t - S.round.finishedAt >= CONFIG.RESULT_DELAY_MS) showResult();
  });

  showTitle();
})();
