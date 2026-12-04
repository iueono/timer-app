// 時間の計算：タイマーとストップウォッチの状態と、時間の計算・表示用の文字づくり
// （画面には触らない）
const Clock = (() => {
  // ---- 表示用の文字づくり ----
  const pad = (n) => String(n).padStart(2, "0");
  const fmtHMS = (sec) => {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };
  const fmtSW = (ms) => {
    const cs = Math.floor(ms / 10) % 100, totalS = Math.floor(ms / 1000);
    const h = Math.floor(totalS / 3600), m = Math.floor((totalS % 3600) / 60), s = totalS % 60;
    const main = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    return { main, cs: "." + pad(cs), text: `${main}.${pad(cs)}` };
  };

  // ---- 入力欄の値 ⇔ ミリ秒 ----
  const inputsToMs = (hv, mv, sv) => {
    const clamp = (v, max) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    const max = CONFIG.TIMER_MAX;
    const h = clamp(hv, max.h), m = clamp(mv, max.m), s = clamp(sv, max.s);
    return (h * 3600 + m * 60 + s) * 1000;
  };
  const msToHMS = (ms) => {
    const sec = Math.round(ms / 1000);
    return { h: Math.floor(sec / 3600), m: Math.floor((sec % 3600) / 60), s: sec % 60 };
  };

  // ---- タイマー ----
  const T = { total: CONFIG.TIMER_DEFAULT_MS, remaining: CONFIG.TIMER_DEFAULT_MS, endAt: 0, running: false, done: false };

  // 残り時間を更新する。ちょうど終わったときは true を返す
  const timerUpdate = (now) => {
    if (!T.running) return false;
    T.remaining = Math.max(0, T.endAt - now);
    if (T.remaining === 0) { T.running = false; T.done = true; return true; }
    return false;
  };
  // 止めて、時間を ms に設定し直す
  const timerSet = (ms) => {
    T.running = false; T.done = false;
    T.total = T.remaining = ms;
  };
  // スタート／一時停止。画面を描き直す必要がないときは false を返す
  const timerToggle = (now, inputMs) => {
    if (T.done) { T.done = false; T.remaining = T.total; return true; }
    if (T.running) {
      T.remaining = Math.max(0, T.endAt - now); T.running = false;
    } else {
      if (T.remaining === T.total) { T.total = T.remaining = inputMs; }
      if (T.remaining <= 0) return false;
      T.endAt = now + T.remaining; T.running = true;
    }
    return true;
  };
  // +1分。時間を設定し直したときは、その ms を返す（それ以外は null）
  const timerPlus = (now, inputMs) => {
    const plus = CONFIG.TIMER_PLUS_MS;
    if (T.done) { T.done = false; T.total = T.remaining = plus; T.endAt = now + plus; T.running = true; }
    else if (T.running) { T.endAt += plus; T.total += plus; }
    else if (T.remaining < T.total) { T.remaining += plus; T.total += plus; }
    else {
      const ms = Math.min(inputMs + plus, CONFIG.TIMER_MAX_MS);
      timerSet(ms);
      return ms;
    }
    return null;
  };

  // ---- ストップウォッチ ----
  const S = { running: false, startAt: 0, acc: 0, laps: [] };

  const swElapsed = (now) => S.acc + (S.running ? now - S.startAt : 0);
  const swToggle = (now) => {
    if (S.running) { S.acc += now - S.startAt; S.running = false; }
    else { S.startAt = now; S.running = true; }
  };
  // ラップを記録する。記録しなかったときは false を返す
  const swLap = (now) => {
    if (!S.running) return false;
    S.laps.push(swElapsed(now));
    return true;
  };
  // リセットする。リセットしなかったときは false を返す
  const swReset = () => {
    if (S.running) return false;
    S.acc = 0; S.laps = [];
    return true;
  };
  // 各ラップの区間タイムと、最速・最遅（ラップが2つ以上のときだけ）
  const lapStats = () => {
    const splits = S.laps.map((t, i) => t - (i ? S.laps[i - 1] : 0));
    const best = splits.length > 1 ? Math.min(...splits) : null, worst = splits.length > 1 ? Math.max(...splits) : null;
    return { splits, best, worst };
  };

  return {
    timer: T, sw: S,
    fmtHMS, fmtSW, inputsToMs, msToHMS,
    timerUpdate, timerSet, timerToggle, timerPlus,
    swElapsed, swToggle, swLap, swReset, lapStats,
  };
})();
