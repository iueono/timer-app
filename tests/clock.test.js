// clock.js のテスト（Node.js で実行: node --test tests/）
// config.js と clock.js はブラウザ用の普通のスクリプトなので、vm で読み込んで中の CONFIG と Clock を取り出す
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ctx = vm.createContext({});
for (const f of ["config.js", "clock.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "js", f), "utf8"), ctx);
}
const { CONFIG, Clock } = vm.runInContext("({ CONFIG, Clock })", ctx);
const level3 = CONFIG.LEVELS[2];

test("ズレ = 取り出した時刻 − 焼き始め − 目標時間", () => {
  const r = Clock.newRound(level3, 1000);
  Clock.remove(r, 0, 1000 + 3000 + 120); // バンズ 3秒 → 0.12秒遅い
  Clock.remove(r, 2, 1000 + 10000 - 450); // パティ 10秒 → 0.45秒早い
  assert.equal(r.items[0].error, 120);
  assert.equal(r.items[2].error, -450);
  assert.equal(Clock.phase(r, 20000), "cooking");
});

test("焼き始める前と、取り出し済みのものは取り出せない", () => {
  const r = Clock.newRound(level3, 5000);
  assert.equal(Clock.remove(r, 0, 4999), null);
  assert.ok(Clock.remove(r, 0, 8000));
  assert.equal(Clock.remove(r, 0, 9000), null);
  assert.equal(r.items[0].error, 0);
});

test("全部取り出したら done", () => {
  const r = Clock.newRound(level3, 0);
  Clock.remove(r, 0, 3000);
  Clock.remove(r, 1, 5000);
  assert.equal(Clock.phase(r, 5000), "cooking");
  Clock.remove(r, 2, 10000);
  assert.equal(Clock.phase(r, 10000), "done");
  assert.equal(r.finishedAt, 10000);
});

test("取り出し忘れは目標 + AUTO_BURN_MS で自動的に焦げて終わる", () => {
  const r = Clock.newRound(level3, 0);
  assert.equal(Clock.autoBurn(r, 3000 + CONFIG.AUTO_BURN_MS - 1).length, 0);
  const burned = Clock.autoBurn(r, 3000 + CONFIG.AUTO_BURN_MS);
  assert.equal(burned.length, 1);
  assert.equal(burned[0].key, "bun");
  assert.equal(burned[0].auto, true);
  assert.equal(Clock.score(burned[0].error), 0);
});

test("点数と焼き加減", () => {
  assert.equal(Clock.score(0), 100);
  assert.equal(Clock.score(750), 50);
  assert.equal(Clock.score(-750), 50);
  assert.equal(Clock.score(5000), 0);
  assert.equal(Clock.doneness(0), 0);
  assert.equal(Clock.doneness(-99999), -1);
  assert.equal(Clock.doneness(99999), 1);
  assert.equal(Clock.verdict(30).type, "perfect");
  assert.equal(Clock.verdict(-800).type, "early");
  assert.equal(Clock.verdict(800).type, "late");
});

test("結果のまとめ: 平均点・称号・くせ", () => {
  const r = Clock.newRound(level3, 0);
  Clock.remove(r, 0, 3000 - 300);
  Clock.remove(r, 1, 5000 - 300);
  Clock.remove(r, 2, 10000 - 900);
  const s = Clock.summary(r);
  assert.equal(s.items.length, 3);
  assert.equal(s.total, 80 + 80 + 40);
  assert.equal(s.rank.title, CONFIG.RANKS.find((x) => s.avg >= x.min).title);
  assert.match(s.habit, /せっかち/);
  assert.match(s.scale, /長い時間ほど/);
});

test("表示用の文字", () => {
  assert.equal(Clock.fmtSigned(123), "+0.123秒");
  assert.equal(Clock.fmtSigned(-1500), "-1.500秒");
  assert.equal(Clock.fmtTarget(10000), "10秒");
});

test("取り出し忘れがあれば、くせの分析ではなく操作の案内を出す", () => {
  const r = Clock.newRound(level3, 0);
  Clock.autoBurn(r, 99999);
  const s = Clock.summary(r);
  assert.match(s.habit, /取り出し忘れ/);
  assert.equal(s.scale, "");
});

// ---- Lv.5 エクストラ（フライパンに入れる時刻が食材ごとに違う） ----
const level5 = CONFIG.LEVELS.find((lv) => lv.extra);

test("エクストラ: ズレはフライパンに入れた時刻から数える", () => {
  const r = Clock.newRound(level5, 1000);
  const egg = r.items.findIndex((it) => it.key === "egg"); // 1秒後に入れる、6秒
  Clock.remove(r, egg, 1000 + 1000 + 6000 + 200);
  assert.equal(r.items[egg].error, 200);
  assert.equal(Clock.itemStart(r, r.items[egg]), 2000);
});

test("エクストラ: フライパンに入れる前は取り出せない", () => {
  const r = Clock.newRound(level5, 0);
  const bun = r.items.findIndex((it) => it.key === "bun"); // 3秒後に入れる
  assert.equal(Clock.remove(r, bun, 2999), null);
  assert.ok(Clock.remove(r, bun, 3000));
});

test("エクストラ: 取り出し忘れは、その食材を入れた時刻 + 目標 + AUTO_BURN_MS で焦げる", () => {
  const r = Clock.newRound(level5, 0);
  // いちばん早く焦げるのは焼きパイナップル（2秒後に入れる + 4秒）
  assert.equal(Clock.autoBurn(r, 2000 + 4000 + CONFIG.AUTO_BURN_MS - 1).length, 0);
  const burned = Clock.autoBurn(r, 2000 + 4000 + CONFIG.AUTO_BURN_MS);
  assert.deepEqual(burned.map((it) => it.key), ["pineapple"]);
  assert.equal(burned[0].error, CONFIG.AUTO_BURN_MS);
});

test("エクストラ: 特別な具材は、どれも名前と感想の文がある", () => {
  for (const it of level5.items) {
    assert.ok(CONFIG.INGREDIENTS[it.key].name);
    for (const kind of ["praise", "early", "late"]) assert.ok(CONFIG.REVIEW[kind][it.key], `${kind}.${it.key}`);
  }
});

test("エクストラ: 4品とも、フライパンに入れる時刻がちがう", () => {
  assert.equal(level5.items.length, 4);
  assert.equal(new Set(level5.items.map((it) => it.drop)).size, 4);
});

test("drop を書かないレベルは、合図と同時にフライパンに入れる（0）", () => {
  const r = Clock.newRound(level3, 500);
  assert.ok(r.items.every((it) => it.drop === 0 && Clock.itemStart(r, it) === 500));
});

// ---- お客さんの感想 ----
test("感想: いちばんズレた食材に文句を言い、うまく焼けた食材をほめる", () => {
  const r = Clock.newRound(level3, 0); // バンズ3秒、チーズ5秒、パティ10秒
  Clock.remove(r, 0, 3000); // バンズ ぴったり
  Clock.remove(r, 1, 5000 + 100); // チーズ 少し遅い
  Clock.remove(r, 2, 10000 - 1200); // パティ 1.2秒早い → 生焼け
  const { review } = Clock.summary(r);
  assert.match(review.text, /^パティの中がまだ赤い/);
  assert.match(review.text, /でも、バンズがふんわり/);
});

test("感想: 全部うまく焼けたら、いちばんよい食材をほめる", () => {
  const r = Clock.newRound(level3, 0);
  Clock.remove(r, 0, 3000 + 200);
  Clock.remove(r, 1, 5000);
  Clock.remove(r, 2, 10000 - 100);
  const { review } = Clock.summary(r);
  assert.match(review.text, /^チーズのとろけ具合/);
  assert.equal(review.stars, 5);
});

test("感想: 遅すぎると焦げの文句、星は平均点から 1〜5", () => {
  const r = Clock.newRound(level3, 0);
  Clock.autoBurn(r, 99999);
  const { review } = Clock.summary(r);
  assert.match(review.text, /焦げ|流れ出して/);
  assert.equal(review.stars, 1);
  assert.equal(Clock.review([{ key: "bun", score: 100, error: 0 }], 100).stars, 5);
  assert.equal(Clock.review([{ key: "bun", score: 50, error: 750 }], 50).stars, 3);
});

// ---- 図鑑の段階 ----
test("図鑑: 平均点で星1〜5の段階が決まる", () => {
  assert.equal(Clock.tierOf(0), 1);
  assert.equal(Clock.tierOf(49), 1);
  assert.equal(Clock.tierOf(50), 2);
  assert.equal(Clock.tierOf(84), 2);
  assert.equal(Clock.tierOf(85), 3);
  assert.equal(Clock.tierOf(89), 3);
  assert.equal(Clock.tierOf(90), 4);
  assert.equal(Clock.tierOf(94), 4);
  assert.equal(Clock.tierOf(95), 5);
  assert.equal(Clock.tierOf(100), 5);
  const r = Clock.newRound(level3, 0);
  Clock.autoBurn(r, 99999);
  assert.equal(Clock.summary(r).tier, 1);
});
