// 時間の計算：1回の調理（ラウンド）の状態、判定、点数、結果のまとめ
// （画面には触らない。時刻は Date.now() や performance.now() を直接呼ばず、引数 now / t で受け取る）
//
// 時刻はすべて performance.now() と同じ基準（ページを開いた瞬間からのミリ秒）で受け取る。
// キーやクリックの入力時刻 event.timeStamp も同じ基準なので、そのまま比べられる。
const Clock = (() => {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---- 表示用の文字づくり ----
  // 1234 → "1.234秒"
  const fmtSec = (ms) => `${(ms / 1000).toFixed(3)}秒`;
  // +1234 → "+1.234秒"、-56 → "-0.056秒"
  const fmtSigned = (ms) => `${ms >= 0 ? "+" : "-"}${(Math.abs(ms) / 1000).toFixed(3)}秒`;
  // 目標時間 → "10秒"
  const fmtTarget = (ms) => `${ms / 1000}秒`;

  // ---- ラウンド ----
  // startAt: 焼き始める時刻（スタートを押した時刻 + カウントダウン）
  const newRound = (level, startAt) => ({
    level,
    startAt,
    items: level.items.map((it, index) => ({
      index,
      key: it.key,
      name: CONFIG.INGREDIENTS[it.key].name,
      target: it.target,
      drop: it.drop || 0, // 焼き始めの合図からフライパンに入れるまで（この食材の焼き時間はここから数える）
      removedAt: null, // 取り出した時刻
      error: null, // ズレ（+ は遅い、- は早い）[ミリ秒]
      auto: false, // 取り出し忘れて自動で終わったか
    })),
    finishedAt: null, // 全部取り出した時刻
  });

  // いまの段階: "countdown"（焼く前）→ "cooking"（焼いている）→ "done"（全部取り出した）
  const phase = (round, now) => {
    if (round.finishedAt !== null) return "done";
    return now < round.startAt ? "countdown" : "cooking";
  };

  // 焼き始めてからの経過時間（焼く前は負の値）
  const elapsed = (round, now) => now - round.startAt;

  // その食材をフライパンに入れる時刻（= その食材の焼き始め）
  const itemStart = (round, it) => round.startAt + it.drop;
  // その食材を焼いている時間（フライパンに入れる前は負の値）
  const itemElapsed = (round, it, now) => now - itemStart(round, it);

  const markFinished = (round, t) => {
    if (round.finishedAt === null && round.items.every((it) => it.removedAt !== null)) round.finishedAt = t;
  };

  // index 番目を時刻 t に取り出す。取り出せたらその食材を返す（フライパンに入れる前・取り出し済みなら null）
  const remove = (round, index, t) => {
    const it = round.items[index];
    if (!it || it.removedAt !== null || t < itemStart(round, it)) return null;
    it.removedAt = t;
    it.error = itemElapsed(round, it, t) - it.target;
    markFinished(round, t);
    return it;
  };

  // 取り出し忘れたものを焦げとして終わらせる。新しく終わったものの一覧を返す
  const autoBurn = (round, now) => {
    const burned = [];
    for (const it of round.items) {
      if (it.removedAt === null && itemElapsed(round, it, now) >= it.target + CONFIG.AUTO_BURN_MS) {
        it.removedAt = now;
        it.error = itemElapsed(round, it, now) - it.target;
        it.auto = true;
        burned.push(it);
      }
    }
    markFinished(round, now);
    return burned;
  };

  // ---- 判定 ----
  // 焼き加減: -1（生）… 0（ちょうど）… +1（焦げ）
  const doneness = (error) => clamp(error / CONFIG.DONENESS_RANGE_MS, -1, 1);

  // ズレから点数（0〜100）
  const score = (error) => Math.round(100 * Math.max(0, 1 - Math.abs(error) / CONFIG.SCORE_ZERO_MS));

  // 一言の判定
  const verdict = (error) => {
    if (Math.abs(error) <= CONFIG.PERFECT_MS) return { text: "ぴったり！", type: "perfect" };
    if (error < 0) return { text: Math.abs(error) < 500 ? "少し早い" : "早すぎ（生焼け）", type: "early" };
    return { text: error < 500 ? "少し遅い" : "遅すぎ（焦げ）", type: "late" };
  };

  const rankOf = (avg) => CONFIG.RANKS.find((r) => avg >= r.min);

  // ---- お客さんの感想 ----
  // 星（1〜5）と感想の文。いちばんズレた食材に文句を言い、いちばんうまく焼けた食材をほめる
  const review = (items, avg) => {
    const R = CONFIG.REVIEW;
    const stars = clamp(Math.ceil(avg / 20), 1, 5);
    const byScore = [...items].sort((a, b) => a.score - b.score);
    const worst = byScore[0];
    const bestItem = byScore[byScore.length - 1];
    const lines = [];
    if (worst.score < R.BAD_SCORE) {
      lines.push(R[worst.error < 0 ? "early" : "late"][worst.key]);
      if (bestItem !== worst && bestItem.score >= R.GOOD_SCORE) lines.push(`でも、${R.praise[bestItem.key]}`);
    } else {
      lines.push(R.praise[bestItem.key]);
    }
    lines.push(R.closing[stars]);
    return { stars, text: lines.join("") };
  };

  // ---- 図鑑の段階 ----
  // 平均点（整数）から、図鑑の星の数（1〜3）
  const tierOf = (score) => [...CONFIG.ZUKAN_TIERS].reverse().find((t) => score >= t.min).stars;

  // ---- 結果のまとめ ----
  const summary = (round) => {
    const items = round.items.map((it) => ({
      ...it,
      score: score(it.error),
      verdict: verdict(it.error),
      ratio: it.error / it.target, // 目標時間に対するズレの割合
    }));
    const total = items.reduce((s, it) => s + it.score, 0);
    const avg = total / items.length;
    const meanError = items.reduce((s, it) => s + it.error, 0) / items.length;

    // くせ（全体として早いか遅いか）
    let habit = "早すぎず遅すぎず、バランスのいい感覚です。";
    if (meanError <= -150) habit = `平均 ${fmtSigned(meanError)}。せっかちで、早めに取り出すくせがあります。`;
    else if (meanError >= 150) habit = `平均 ${fmtSigned(meanError)}。のんびり派で、遅めに取り出すくせがあります。`;

    // 長い時間ほどズレが大きいか（2品以上のとき）
    let scale = "";
    if (items.length >= 2) {
      const sorted = [...items].sort((a, b) => a.target - b.target);
      const shortErr = Math.abs(sorted[0].error);
      const longErr = Math.abs(sorted[sorted.length - 1].error);
      scale = longErr > shortErr
        ? "長い時間ほど大きくずれました。人の時間感覚は、数える時間が長いほどズレも大きくなると言われています。"
        : "長い時間でもズレが広がりませんでした。最後まで集中して数えられています。";
    }

    // 取り出し忘れがあったときは、くせの分析より操作の案内を優先する
    if (items.some((it) => it.auto)) {
      habit = "取り出し忘れがありました。キー（A・S・D・F）か、フライパンのクリック・タップで取り出せます。";
      scale = "";
    }

    return { items, total, avg, rank: rankOf(avg), meanError, habit, scale, review: review(items, avg), tier: tierOf(Math.round(avg)) };
  };

  return { fmtSec, fmtSigned, fmtTarget, newRound, phase, elapsed, itemStart, itemElapsed, remove, autoBurn, doneness, score, verdict, rankOf, review, tierOf, summary };
})();
