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
  // タイトルのロゴ画像（読みこめなければ、文字の看板で続ける）
  let logo = null;
  PIXI.Assets.setPreferences({ preferWorkers: false }); // 画像1枚だけなので、別スレッドを使わずに読みこむ
  // ファイルを直接開いたときなどに読みこみが終わらないことがあるので、2秒で待つのをやめる
  try {
    logo = await Promise.race([
      PIXI.Assets.load(CONFIG.LOGO_URL),
      new Promise((resolve) => setTimeout(() => resolve(null), 2000)),
    ]);
  } catch (e) { logo = null; }
  // スマホなど、指でさわって操作する画面か（マウスをのせられず、指で押す）。画面の案内を「タップ」にする
  const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  Draw.init(app, logo, { touch });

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
  // 音のファイルは使わず、Web Audio でその場で作る。
  // master … 全体の音量。bus … 画面ごとの効果音（画面を切りかえたら、予約していた音ごと消す）
  let audioCtx = null;
  let master = null;
  let bus = null;
  let noiseBuf = null;
  let sizzle = null;
  const newBus = () => {
    if (!audioCtx) return;
    if (bus) {
      const old = bus;
      old.gain.setTargetAtTime(0, audioCtx.currentTime, 0.03);
      setTimeout(() => old.disconnect(), 400); // 消え終わってから外す（時間を数えるためではない）
    }
    bus = audioCtx.createGain();
    bus.connect(master);
  };
  const ensureAudio = () => {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const comp = audioCtx.createDynamicsCompressor(); // 音が重なっても割れないようにする
        master = audioCtx.createGain();
        master.gain.value = CONFIG.SOUND.MASTER;
        master.connect(comp).connect(audioCtx.destination);
        // 2秒ぶんのザーッという音（ジュージュー・シャーン・ドン の材料）
        noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate * 2, audioCtx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        newBus();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (e) { audioCtx = null; }
  };
  // performance.now() 基準の時刻 at を、Web Audio の時刻に直す。音が耳に届くまでの遅れ（outputLatency）のぶん早めに予約する
  const audioTime = (at) => {
    const latency = audioCtx.outputLatency || audioCtx.baseLatency || 0;
    return Math.max(audioCtx.currentTime, audioCtx.currentTime + (at - now()) / 1000 - latency);
  };
  // 音程のある音。type: 波の形, to: 終わりの高さ（すべらせる）, lp: こもらせる, vib: ビブラートの速さ, hold: 音量を保つ長さ
  // o.t を指定すると、Web Audio の時刻でそのまま予約する（BGM 用）
  const tone = (freq, dur, at = now(), o = {}) => {
    if (!audioCtx) return;
    const t = o.t ?? audioTime(at);
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = o.type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    if (o.vib) {
      const lfo = audioCtx.createOscillator();
      const depth = audioCtx.createGain();
      lfo.frequency.value = o.vib;
      depth.gain.value = freq * 0.012;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.05);
    }
    const vol = o.vol ?? 0.2;
    const atk = o.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + atk);
    if (o.hold) g.gain.setValueAtTime(vol, t + atk + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    let out = g;
    if (o.lp) {
      const f = audioCtx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = o.lp;
      out = g.connect(f);
    }
    out.connect(o.dest || bus);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  };
  // ザーッという音を、フィルターで形を変えて鳴らす。filter: bandpass/lowpass/highpass, freq → to へすべらせる
  const noise = (dur, at = now(), o = {}) => {
    if (!audioCtx) return;
    const t = o.t ?? audioTime(at);
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = audioCtx.createBiquadFilter();
    f.type = o.filter || "bandpass";
    f.frequency.setValueAtTime(o.freq || 1000, t);
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    f.Q.value = o.q ?? 1;
    const g = audioCtx.createGain();
    const vol = o.vol ?? 0.2;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + (o.attack ?? 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(o.dest || bus);
    src.start(t, Math.random() * 1.5);
    src.stop(t + dur + 0.05);
  };
  // 焼いている間のジュージュー（ずっと鳴らしておき、焼いているフライパンの数で大きさを変える）
  const startSizzle = () => {
    if (!audioCtx || sizzle) return;
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const hp = audioCtx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2500;
    const peak = audioCtx.createBiquadFilter();
    peak.type = "peaking";
    peak.frequency.value = 6500;
    peak.gain.value = 8;
    sizzle = audioCtx.createGain();
    sizzle.gain.value = 0;
    src.connect(hp).connect(peak).connect(sizzle).connect(master);
    src.start();
  };
  const setSizzle = (pans) => {
    if (!sizzle) return;
    sizzle.gain.setTargetAtTime(Math.min(2.5, pans) * CONFIG.SOUND.SIZZLE, audioCtx.currentTime, 0.08);
  };

  // 効果音。at は鳴らす時刻（performance.now() の基準）
  const N = (n) => 440 * 2 ** ((n - 69) / 12); // 音の番号（60 = ド）→ 周波数
  const brass = (f, dur, at, vol = 0.07) => tone(f, dur, at, { type: "sawtooth", vol, lp: 2600, attack: 0.03, hold: dur * 0.55, vib: dur > 0.5 ? 5.5 : 0 });
  const cymbal = (at, dur = 1.2, vol = 0.1) => noise(dur, at, { filter: "highpass", freq: 6000, vol, attack: 0.002 });
  const Sfx = {
    // メニューのカードにマウスをのせたとき「ポッ」（まだ音の準備ができていなければ鳴らない）
    hover: (at = now()) => tone(900, 0.06, at, { to: 1300, type: "triangle", vol: 0.08 }),
    // ボタン・キーで選んだとき「ピコッ」
    click: (at = now()) => { tone(1500, 0.05, at, { type: "triangle", vol: 0.12 }); tone(2250, 0.05, at + 30, { vol: 0.07 }); },
    // 3・2・1
    count: (at) => { tone(CONFIG.BEEP_COUNT_HZ, 0.13, at, { type: "square", vol: 0.1, lp: 3000 }); tone(CONFIG.BEEP_COUNT_HZ * 2, 0.08, at, { vol: 0.08 }); },
    // 焼き始めの合図「ジャン！」と、火がつく「ボッ」
    go: (at) => {
      [N(72), N(76), N(79), N(84)].forEach((f) => tone(f, 0.45, at, { type: "square", vol: 0.05, lp: 2800 }));
      tone(CONFIG.BEEP_START_HZ, 0.35, at, { vol: 0.14 });
      Sfx.ignite(at);
    },
    ignite: (at) => { noise(0.5, at, { filter: "lowpass", freq: 250, to: 3200, vol: 0.32, attack: 0.02 }); tone(120, 0.25, at, { to: 45, vol: 0.32 }); },
    // あとから食材がフライパンに入る「ジュワッ」（合図の音も重ねる）
    drop: (at) => {
      tone(CONFIG.BEEP_DROP_HZ, 0.12, at, { vol: 0.16 });
      tone(170, 0.12, at, { to: 60, vol: 0.28 });
      noise(0.55, at, { filter: "highpass", freq: 3500, vol: 0.2, attack: 0.01 });
      Sfx.ignite(at);
    },
    // 取り出してお皿へ飛ぶ「ヒュッ」
    whoosh: (at) => noise(0.3, at, { freq: 500, to: 3200, q: 2.5, vol: 0.16, attack: 0.06 }),
    // 判定の音（ズレが小さいほどきらきら）
    perfect: (at) => {
      [N(84), N(88), N(91), N(96)].forEach((f, i) => tone(f, 0.3, at + i * 55, { type: "triangle", vol: 0.15 }));
      [N(103), N(108), N(110)].forEach((f, i) => tone(f, 0.5, at + 230 + i * 60, { vol: 0.05 }));
      cymbal(at + 60, 0.6, 0.05);
    },
    great: (at) => [N(79), N(84), N(88)].forEach((f, i) => tone(f, 0.22, at + i * 55, { type: "triangle", vol: 0.14 })),
    good: (at) => tone(CONFIG.POP_HZ, 0.16, at, { to: CONFIG.POP_HZ * 1.5, vol: 0.2 }),
    raw: (at) => { tone(N(62), 0.15, at, { type: "square", vol: 0.07, lp: 1500 }); tone(N(58), 0.25, at + 140, { type: "square", vol: 0.07, lp: 1500 }); },
    burnt: (at) => { noise(0.7, at, { freq: 1600, to: 500, q: 0.7, vol: 0.2, attack: 0.04 }); tone(N(55), 0.4, at, { type: "sawtooth", to: N(43), vol: 0.07, lp: 900 }); },
    // 取り出し忘れて焦げた「プシュー」
    burn: (at) => { noise(1.0, at, { freq: 1300, to: 400, q: 0.6, vol: 0.28, attack: 0.05 }); tone(300, 0.8, at, { type: "sawtooth", to: 90, vol: 0.08, lp: 800 }); },
    // トレーに着地「コトッ」
    land: (at) => { tone(480, 0.09, at, { to: 230, type: "triangle", vol: 0.22 }); noise(0.05, at, { freq: 2600, vol: 0.08 }); },
    // できあがり「ピン・ポーン」＋「ジャーン」
    done: (at) => {
      CONFIG.BELL_HZ.forEach((f, i) => tone(f, 0.6, at + i * 280, { vol: 0.2 }));
      [N(72), N(76), N(79)].forEach((f) => brass(f, 0.7, at + 600, 0.05));
      cymbal(at + 600, 1.0, 0.07);
    },
    // 結果発表：ドラムロール → 「ドン！」
    drumroll: (at, dur) => {
      for (let t = 0; t < dur; t += 45) noise(0.07, at + t, { freq: 1800, q: 0.8, vol: 0.04 + 0.12 * (t / dur) });
    },
    stamp: (at) => {
      tone(95, 0.5, at, { to: 38, vol: 0.5 });
      noise(0.3, at, { filter: "lowpass", freq: 900, vol: 0.3 });
      cymbal(at, 1.1, 0.1);
    },
    star: (at, i) => tone(N([84, 86, 88, 91, 93][i]), 0.22, at, { type: "triangle", vol: 0.15 }),
    newBest: (at) => [N(88), N(91), N(96), N(100)].forEach((f, i) => tone(f, 0.18, at + i * 70, { type: "square", vol: 0.05, lp: 4000 })),
    sparkle: (at) => [0, 2, 4, 7, 9, 12, 14, 16].forEach((k, i) => tone(N(96 + k), 0.2, at + i * 35, { vol: 0.05 })),
    // 星の数に合わせたファンファーレ（星1つはしょんぼりトロンボーン）
    fanfare: (at, stars) => {
      if (stars === 5) {
        [N(67), N(67), N(67), N(72)].forEach((f, i) => brass(f, i < 3 ? 0.12 : 0.3, at + i * 110));
        [N(72), N(76), N(79), N(84)].forEach((f) => brass(f, 1.6, at + 480, 0.06));
        tone(N(48), 1.6, at + 480, { type: "triangle", vol: 0.2 });
        cymbal(at + 480, 1.8, 0.12);
      } else if (stars === 4) {
        [N(67), N(72), N(76)].forEach((f, i) => brass(f, 0.12, at + i * 110));
        [N(72), N(76), N(79)].forEach((f) => brass(f, 1.0, at + 340, 0.06));
        cymbal(at + 340, 1.2, 0.08);
      } else if (stars === 3) {
        [N(72), N(76), N(79)].forEach((f) => { brass(f, 0.15, at, 0.05); brass(f, 0.6, at + 180, 0.05); });
      } else if (stars === 2) {
        tone(N(76), 0.25, at, { type: "triangle", vol: 0.15 });
        tone(N(72), 0.45, at + 200, { type: "triangle", vol: 0.15 });
      } else {
        [N(67), N(66), N(65)].forEach((f, i) => brass(f, 0.38, at + i * 380, 0.08));
        brass(N(64), 1.3, at + 3 * 380, 0.08);
      }
    },
  };

  // ---- BGM（メニュー画面だけ） ----
  // 楽譜（config の BGM）を、少し先の分まで Web Audio に予約していく。予約は毎フレームの処理で足す
  const B = CONFIG.BGM;
  const bgm = { on: false, gain: null, step: 0, next: 0, src: null };
  // 曲のファイルは、ページを開いたらすぐ読みはじめる（音に直すのは、音の準備ができてから）
  let bgmData = null; // ファイルの中身
  let bgmBuffer = null; // 音に直したもの
  let bgmDecoding = null;
  fetch(B.URL).then((r) => (r.ok ? r.arrayBuffer() : null)).then((d) => { bgmData = d; }).catch(() => { bgmData = null; });
  const decodeBgm = () => {
    if (!bgmDecoding) {
      bgmDecoding = audioCtx.decodeAudioData(bgmData)
        .then((buf) => { bgmBuffer = buf; })
        .catch(() => { bgmData = null; });
    }
    return bgmDecoding;
  };
  // 曲のファイルを最初から、くり返し流す
  const playBgmFile = () => {
    const src = audioCtx.createBufferSource();
    src.buffer = bgmBuffer;
    src.loop = true;
    src.connect(bgm.gain);
    src.start();
    bgm.src = src;
  };
  let bgmEnabled = (() => {
    try { return localStorage.getItem(B.STORAGE_KEY) !== "off"; } catch (e) { return true; }
  })();
  const STEPS = B.CHORDS.length * 16;
  const melodyAt = new Map(B.MELODY.map(([bar, pos, note, len]) => [bar * 16 + pos, { note, len }]));
  const chordAt = (step) => {
    const bar = Math.floor(step / 16);
    const ch = B.CHORD_CHANGES.find(([b, pos]) => b === bar && step % 16 >= pos);
    return ch ? ch[2] : B.CHORDS[bar];
  };
  // 16分音符1つぶんの音を予約する。t は Web Audio の時刻、d は16分音符の長さ（秒）
  const bgmStep = (step, t, d) => {
    const out = bgm.gain;
    const pos = step % 16;
    const chord = chordAt(step);
    // メロディー（こもらせた矩形波で、ゲーム機のような音）
    const m = melodyAt.get(step);
    if (m) tone(N(m.note), m.len * d * 0.95, 0, { t, type: "square", vol: 0.07, lp: 3200, dest: out });
    // ベース（1拍目と3拍目に根音、その裏でオクターブ上にはねる）
    const root = chord[0] - 12;
    const bass = { 0: root, 6: root + 12, 8: root + 7, 12: root + 12, 14: root }[pos];
    if (bass !== undefined) tone(N(bass), d * 1.6, 0, { t, type: "triangle", vol: 0.2, dest: out });
    // 裏拍のコード（ズンチャッのチャッ）
    if (pos % 4 === 2) chord.forEach((n) => tone(N(n + 12), d * 0.8, 0, { t, type: "square", vol: 0.022, lp: 2000, dest: out }));
    // ドラム（バスドラ・スネア・ハイハット）
    if (pos === 0 || pos === 8 || pos === 10) tone(130, 0.12, 0, { t, to: 45, vol: 0.28, dest: out });
    if (pos === 4 || pos === 12) noise(0.12, 0, { t, freq: 1800, q: 0.7, vol: 0.12, dest: out });
    if (pos % 2 === 0) noise(0.035, 0, { t, filter: "highpass", freq: 7000, vol: pos % 4 === 2 ? 0.05 : 0.025, dest: out });
  };
  const bgmStart = () => {
    if (!audioCtx || bgm.on || !bgmEnabled) return;
    bgm.on = true;
    bgm.gain = audioCtx.createGain();
    bgm.gain.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    bgm.gain.connect(master);
    bgm.step = 0;
    bgm.next = audioCtx.currentTime + 0.1;
    bgm.src = null;
    const g = bgm.gain;
    const fadeIn = (vol) => g.gain.exponentialRampToValueAtTime(vol, audioCtx.currentTime + 0.6);
    if (bgmBuffer) {
      fadeIn(B.FILE_VOLUME);
      playBgmFile();
    } else if (bgmData) {
      // まだ音に直していなければ、直し終わってから流す（そのあいだにゲームを始めていたら流さない）
      decodeBgm().then(() => {
        if (!bgm.on || bgm.gain !== g) return;
        if (bgmBuffer) { fadeIn(B.FILE_VOLUME); playBgmFile(); } else { fadeIn(B.VOLUME); }
      });
    } else {
      fadeIn(B.VOLUME); // ファイルがなければ、楽譜の曲
    }
  };
  const bgmStop = () => {
    if (!bgm.on) return;
    bgm.on = false;
    const g = bgm.gain;
    const src = bgm.src;
    g.gain.setTargetAtTime(0, audioCtx.currentTime, 0.08);
    setTimeout(() => { if (src) src.stop(); g.disconnect(); }, 800); // 消え終わってから止める（時間を数えるためではない）
  };
  // 毎フレーム呼ぶ。0.3秒先までの音を予約しておく
  const bgmUpdate = () => {
    // 曲のファイルを流している（または音に直している）あいだは、楽譜の曲は予約しない
    if (!bgm.on || bgm.src || (bgmData && !bgmBuffer)) return;
    const d = 60 / B.TEMPO / 4;
    // タブを切りかえていたなどで予約が遅れたら、いまから続ける（たまった音をまとめて鳴らさない）
    if (bgm.next < audioCtx.currentTime) bgm.next = audioCtx.currentTime + 0.05;
    while (bgm.next < audioCtx.currentTime + 0.3) {
      bgmStep(bgm.step, bgm.next, d);
      bgm.next += d;
      bgm.step = (bgm.step + 1) % STEPS;
    }
  };
  const isMenu = () => S.scene === "title" || S.scene === "zukan";
  const toggleBgm = () => {
    bgmEnabled = !bgmEnabled;
    try { localStorage.setItem(B.STORAGE_KEY, bgmEnabled ? "on" : "off"); } catch (e) { /* 保存できなくても遊べる */ }
    if (bgmEnabled && isMenu()) bgmStart();
    else bgmStop();
  };

  // 取り出したときの音（判定とズレの大きさで変える）と、お皿に着地する音
  const takeOutSound = (it, t) => {
    Sfx.whoosh(t);
    const err = Math.abs(it.error);
    if (it.auto) Sfx.burn(t);
    else if (Clock.verdict(it.error).type === "perfect") Sfx.perfect(t);
    else if (err < CONFIG.FX.GREAT_MS) Sfx.great(t);
    else if (err < CONFIG.FX.GOOD_MS) Sfx.good(t);
    else if (it.error < 0) Sfx.raw(t);
    else Sfx.burnt(t);
    Sfx.land(t + CONFIG.PLATE_FLY_MS);
  };

  // ---- 画面の状態 ----
  const S = { scene: "title", level: null, round: null, sum: null, isNewBest: false, called: null, resultAt: -1e9 };

  const showTitle = () => {
    S.scene = "title";
    newBus();
    bgmStart();
    const { levels, zukan: zukanBtn, bgm } = Draw.showTitle(best, zukan, { bgm: bgmEnabled });
    levels.forEach((btn, i) => {
      btn.on("pointertap", () => startLevel(CONFIG.LEVELS[i]));
      btn.on("pointerover", () => Sfx.hover()); // マウスをのせたら「ポッ」
    });
    zukanBtn.on("pointertap", showZukan);
    // BGM のボタン（指でさわる画面だけ。キーボードでは M キー）
    if (bgm) bgm.on("pointertap", () => { toggleBgm(); bgm.setLabel(Draw.bgmLabel(bgmEnabled)); });
  };

  const showZukan = () => {
    S.scene = "zukan";
    ensureAudio();
    newBus();
    bgmStart();
    Sfx.click();
    Draw.showZukan(zukan).back.on("pointertap", showTitle);
  };

  const bindKitchen = () => {
    Draw.showKitchen(S.round).forEach((box, i) => box.on("pointerdown", (e) => takeOut(i, inputTime(e.nativeEvent || e))));
  };

  const startLevel = (level) => {
    ensureAudio();
    newBus();
    bgmStop(); // 焼いている間は BGM を流さない（拍で数えられてしまうため）
    startSizzle();
    Sfx.click();
    const startAt = now() + CONFIG.COUNTDOWN_MS;
    S.scene = "kitchen";
    S.level = level;
    S.round = Clock.newRound(level, startAt);
    // カウントダウンの音（3・2・1 と、焼き始めの合図）
    for (let k = 3; k >= 1; k--) Sfx.count(startAt - k * 1000);
    Sfx.go(startAt);
    // エクストラ：あとから食材をフライパンに入れる音
    for (const it of level.items) if (it.drop) Sfx.drop(startAt + it.drop);
    bindKitchen();
  };

  const takeOut = (index, t) => {
    if (S.scene !== "kitchen") return;
    const it = Clock.remove(S.round, index, t);
    if (it) takeOutSound(it, t);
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
      // 結果発表の音を、画面の演出と同じ流れで予約する
      newBus();
      S.resultAt = now();
      const stars = S.sum.review.stars;
      const tl = Draw.resultTimeline(stars);
      const at = S.resultAt;
      Sfx.drumroll(at + 150, tl.stamp - 150);
      Sfx.stamp(at + tl.stamp);
      if (S.isNewBest) Sfx.newBest(at + tl.best);
      for (let i = 0; i < stars; i++) Sfx.star(at + tl.stars + i * tl.step, i);
      Sfx.fanfare(at + tl.fanfare, stars);
      if (S.zukanNew) Sfx.sparkle(at + tl.zukan);
    }
    const { retry, back } = Draw.showResult(S.round, S.sum, best[S.level.id], S.isNewBest, S.zukanNew, S.resultAt);
    retry.on("pointertap", () => { S.sum = null; startLevel(S.level); });
    back.on("pointertap", () => { S.sum = null; showTitle(); });
  };

  // ブラウザは、最初にクリックかキーを押すまで音を出せないので、そのときに音の準備をする
  // 音の準備ができたら、メニュー画面なら BGM を流し始める
  const onFirstInput = () => {
    ensureAudio();
    if (isMenu()) bgmStart();
  };
  window.addEventListener("pointerdown", onFirstInput);

  // ---- キーボード ----
  window.addEventListener("keydown", (e) => {
    onFirstInput();
    // M: BGM のオン・オフ（どの画面でも）
    if (e.key.toLowerCase() === "m" && !e.repeat) { toggleBgm(); return; }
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
    const t = now();
    Draw.tick(t); // 紙吹雪などの演出は、どの画面でも動かす
    bgmUpdate();
    if (S.scene !== "kitchen") { setSizzle(0); return; }
    for (const it of Clock.autoBurn(S.round, t)) takeOutSound(it, t);
    // ジュージューは焼いているフライパンの数だけ大きく。パチパチはランダムにはねる（リズムがないので数えるヒントにならない）
    const cooking = S.round.items.filter((it) => it.removedAt === null && Clock.itemElapsed(S.round, it, t) >= 0).length;
    setSizzle(cooking);
    for (let i = 0; i < cooking; i++) {
      if (Math.random() < CONFIG.SOUND.CRACKLE) noise(0.025, t, { filter: "highpass", freq: 2500 + Math.random() * 4000, vol: 0.02 + Math.random() * 0.06 });
    }
    // 全部そろったら、お店の呼び出し音（ピン・ポーン）を1回だけ鳴らす
    if (Clock.phase(S.round, t) === "done" && S.called !== S.round) {
      S.called = S.round;
      Sfx.done(t);
    }
    Draw.updateKitchen(S.round, t);
    if (Clock.phase(S.round, t) === "done" && t - S.round.finishedAt >= CONFIG.RESULT_DELAY_MS) showResult();
  });

  showTitle();
})();
