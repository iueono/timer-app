// 描画：画面（文字盤・数字・ボタンの文字・ラップ一覧・タブ・タブのタイトル）を書きかえる
const Draw = (() => {
  const $ = (id) => document.getElementById(id);
  const BASE_TITLE = document.title;
  const C = CONFIG.RING_LENGTH;
  const T = Clock.timer, S = Clock.sw;
  const tIn = { h: $("t-h"), m: $("t-m"), s: $("t-s") };

  // 目盛りを描いて、リングの準備をする（最初に1回だけ呼ぶ）
  const init = () => {
    for (const gid of ["t-ticks", "s-ticks"]) {
      const g = $(gid);
      for (let i = 0; i < CONFIG.TICK_COUNT; i++) {
        const a = (i / CONFIG.TICK_COUNT) * 2 * Math.PI, long = i % CONFIG.TICK_LONG_EVERY === 0;
        const r1 = 97, r2 = long ? 92 : 94.5;
        const l = document.createElementNS("http://www.w3.org/2000/svg", "line");
        l.setAttribute("x1", 100 + r1 * Math.cos(a)); l.setAttribute("y1", 100 + r1 * Math.sin(a));
        l.setAttribute("x2", 100 + r2 * Math.cos(a)); l.setAttribute("y2", 100 + r2 * Math.sin(a));
        l.setAttribute("stroke-width", long ? 1.2 : 0.6);
        g.appendChild(l);
      }
    }
    for (const pid of ["t-prog", "s-prog"]) {
      $(pid).style.strokeDasharray = C;
    }
  };
  const setRing = (el, frac) => { el.style.strokeDashoffset = C * (1 - Math.max(0, Math.min(1, frac))); };

  // ---- タイマー ----
  const writeInputs = (ms) => {
    const v = Clock.msToHMS(ms);
    tIn.h.value = v.h; tIn.m.value = v.m; tIn.s.value = v.s;
  };
  const renderTimer = () => {
    const sec = Math.ceil(T.remaining / 1000);
    $("t-digits").textContent = Clock.fmtHMS(sec);
    setRing($("t-prog"), T.total ? T.remaining / T.total : 0);
    $("t-dial").classList.toggle("done", T.done);
    $("t-status").textContent = T.done ? "時間です" : T.running ? "カウント中" : (T.remaining < T.total ? "一時停止中" : "準備OK");
    $("t-start").textContent = T.running ? "一時停止" : (T.remaining < T.total && !T.done ? "再開" : "スタート");
    $("t-start").disabled = !T.running && !T.done && T.remaining <= 0;
    const locked = T.running || (T.remaining < T.total && !T.done);
    Object.values(tIn).forEach((el) => (el.disabled = locked));
    if (T.running) document.title = `${Clock.fmtHMS(sec)} – ${BASE_TITLE}`;
    else if (T.done) document.title = `時間です – ${BASE_TITLE}`;
    else document.title = BASE_TITLE;
  };

  // ---- ストップウォッチ ----
  const renderSW = () => {
    const ms = Clock.swElapsed(Date.now()), f = Clock.fmtSW(ms);
    $("s-digits").innerHTML = `${f.main}<small>${f.cs}</small>`;
    setRing($("s-prog"), (ms % CONFIG.SW_RING_MS) / CONFIG.SW_RING_MS);
  };
  const renderSWControls = () => {
    $("s-start").textContent = S.running ? "ストップ" : (S.acc > 0 ? "再開" : "スタート");
    $("s-lap").disabled = !S.running;
    $("s-reset").disabled = S.running || S.acc === 0;
    $("s-status").textContent = S.running ? "計測中" : (S.acc > 0 ? "一時停止中" : "停止中");
  };
  const renderLaps = () => {
    const ul = $("s-laps");
    if (!S.laps.length) { ul.innerHTML = '<li><span class="empty">スタート後に「ラップ」で記録します</span></li>'; return; }
    const { splits, best, worst } = Clock.lapStats();
    let html = '<li class="head"><span>No.</span><span>ラップ</span><span>経過</span></li>';
    for (let i = S.laps.length - 1; i >= 0; i--) {
      const cls = splits[i] === best ? "best" : splits[i] === worst ? "worst" : "";
      html += `<li class="${cls}"><span>${i + 1}</span><span>${Clock.fmtSW(splits[i]).text}</span><span>${Clock.fmtSW(S.laps[i]).text}</span></li>`;
    }
    ul.innerHTML = html;
  };

  // ---- タブ ----
  const showMode = (mode) => {
    const isSW = mode === "stopwatch";
    $("tab-timer").setAttribute("aria-selected", String(!isSW));
    $("tab-stopwatch").setAttribute("aria-selected", String(isSW));
    $("panel-timer").hidden = isSW;
    $("panel-stopwatch").hidden = !isSW;
  };
  const currentMode = () => ($("panel-stopwatch").hidden ? "timer" : "stopwatch");

  return {
    timerInputs: tIn,
    init, writeInputs, renderTimer, renderSW, renderSWControls, renderLaps, showMode, currentMode,
  };
})();
