// 全体の組み立て：ボタン・キーボード・タブの操作、音、くり返し処理
// （config.js → clock.js → draw.js のあとに読み込む）
(() => {
  const $ = (id) => document.getElementById(id);
  const T = Clock.timer, S = Clock.sw;
  const tIn = Draw.timerInputs;

  // ---- 音 ----
  let audioCtx = null;
  const ensureAudio = () => {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
  };
  const chime = () => {
    if (!audioCtx) return;
    const t0 = audioCtx.currentTime;
    for (let rep = 0; rep < CONFIG.CHIME_REPEAT; rep++) {
      CONFIG.CHIME_FREQS.forEach((f, i) => {
        const o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sine"; o.frequency.value = f;
        const t = t0 + rep * 0.9 + i * 0.18;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
        o.connect(g).connect(audioCtx.destination);
        o.start(t); o.stop(t + 0.55);
      });
    }
  };

  Draw.init();

  // ---- タイマー ----
  const readInputs = () => Clock.inputsToMs(tIn.h.value, tIn.m.value, tIn.s.value);

  const tick = () => {
    if (Clock.timerUpdate(Date.now())) chime();
    if (S.running) Draw.renderSW();
    Draw.renderTimer();
  };

  const timerSet = (ms) => {
    Clock.timerSet(ms);
    Draw.writeInputs(ms);
    Draw.renderTimer();
  };
  const timerToggle = () => {
    ensureAudio();
    if (Clock.timerToggle(Date.now(), readInputs())) Draw.renderTimer();
  };
  const timerReset = () => { Clock.timerSet(readInputs()); Draw.renderTimer(); };
  const timerPlus = () => {
    ensureAudio();
    const setMs = Clock.timerPlus(Date.now(), readInputs());
    if (setMs !== null) Draw.writeInputs(setMs);
    Draw.renderTimer();
  };

  $("t-start").addEventListener("click", timerToggle);
  $("t-reset").addEventListener("click", timerReset);
  $("t-plus").addEventListener("click", timerPlus);
  Object.values(tIn).forEach((el) => el.addEventListener("input", () => {
    if (!T.running) { Clock.timerSet(readInputs()); Draw.renderTimer(); }
  }));
  $("t-presets").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sec]"); if (!b) return;
    timerSet(Number(b.dataset.sec) * 1000);
  });

  // ---- ストップウォッチ ----
  const swToggle = () => { Clock.swToggle(Date.now()); Draw.renderSW(); Draw.renderSWControls(); };
  const swLap = () => { if (Clock.swLap(Date.now())) Draw.renderLaps(); };
  const swReset = () => { if (Clock.swReset()) { Draw.renderSW(); Draw.renderSWControls(); Draw.renderLaps(); } };

  $("s-start").addEventListener("click", swToggle);
  $("s-lap").addEventListener("click", swLap);
  $("s-reset").addEventListener("click", swReset);

  // ---- タブ（#timer / #stopwatch） ----
  const fromHash = () => Draw.showMode(location.hash === "#stopwatch" ? "stopwatch" : "timer");
  $("tab-timer").addEventListener("click", () => { Draw.showMode("timer"); try { history.replaceState(null, "", "#timer"); } catch (e) {} });
  $("tab-stopwatch").addEventListener("click", () => { Draw.showMode("stopwatch"); try { history.replaceState(null, "", "#stopwatch"); } catch (e) {} });
  window.addEventListener("hashchange", fromHash);
  fromHash();

  // ---- キーボード ----
  document.addEventListener("keydown", (e) => {
    if (e.target.tagName === "INPUT" || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase(), sw = Draw.currentMode() === "stopwatch";
    if (k === " ") { e.preventDefault(); sw ? swToggle() : timerToggle(); }
    else if (k === "r") { sw ? swReset() : timerReset(); }
    else if (k === "l" && sw) { swLap(); }
  });

  // ---- ループ（バックグラウンドでも終了を検知できるよう interval も併用） ----
  const loop = () => { tick(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  setInterval(tick, CONFIG.CHECK_INTERVAL_MS);

  Draw.renderTimer(); Draw.renderSW(); Draw.renderSWControls(); Draw.renderLaps();
})();
