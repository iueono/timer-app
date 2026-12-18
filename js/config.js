// 設定：アプリ全体で使う決まった値をまとめる（処理は書かない）
const CONFIG = {
  // 食材（name: 表示名、cook: 焼くときの言い方）
  INGREDIENTS: {
    bun: { name: "バンズ", cook: "焼く" },
    patty: { name: "パティ", cook: "焼く" },
    cheese: { name: "チーズ", cook: "溶かす" },
    bacon: { name: "ベーコン", cook: "焼く" },
    // スペシャルバーガー（Lv.5）だけの特別な具材
    wagyu: { name: "和牛パティ", cook: "焼く" },
    egg: { name: "目玉焼き", cook: "焼く" },
    pineapple: { name: "焼きパイナップル", cook: "焼く" },
  },

  // お店の名前（看板とレシート）
  SHOP_NAME: "同時調理キッチン",
  SHOP_SUB: "HAMBURGER",

  // レベルごとのレシピ（menu: 注文票とレシートに出す商品名、desc: 図鑑の説明）
  //   target: ちょうどよい焼き時間 [ミリ秒]
  //   drop:   焼き始めの合図から、その食材をフライパンに入れるまで [ミリ秒]（書かなければ 0 = 合図と同時）
  //           フライパンに入れた瞬間から、その食材の焼き時間を数える
  LEVELS: [
    { id: 1, name: "練習", menu: "ハンバーグ単品", desc: "まずはここから。パティ1枚に集中して、焼き時間を体で覚えよう。", note: "まずは1つだけ", items: [{ key: "patty", target: 5000 }] },
    { id: 2, name: "2品同時", menu: "ハンバーガー", desc: "バンズとパティだけのシンプルな一品。短い時間と長い時間を同時に数える。", note: "短い時間と長い時間", items: [{ key: "bun", target: 3000 }, { key: "patty", target: 8000 }] },
    {
      id: 3, name: "3品同時", menu: "チーズバーガー", desc: "お店の定番。チーズのとろけ具合が味の決め手。", note: "定番の組み合わせ",
      items: [{ key: "bun", target: 3000 }, { key: "cheese", target: 5000 }, { key: "patty", target: 10000 }],
    },
    {
      id: 4, name: "4品同時", menu: "ベーコンチーズバーガー", desc: "具材4つのボリューム満点。近い焼き時間に惑わされないで。", note: "近い時間で迷う",
      items: [{ key: "bun", target: 4000 }, { key: "cheese", target: 6000 }, { key: "bacon", target: 7000 }, { key: "patty", target: 9000 }],
    },
    {
      // エクストラ：特別な具材（和牛・目玉焼き・パイナップル）のスペシャルバーガー。フライパンに入れる時刻も4品でばらばら。
      // 取り出す順番は、入れた順とも焼き時間の順とも違う
      //   和牛パティ 0秒+9秒=9秒、目玉焼き 1秒+6秒=7秒、焼きパイナップル 2秒+4秒=6秒、バンズ 3秒+5秒=8秒
      id: 5, name: "エクストラ", menu: "スペシャルバーガー", desc: "和牛・目玉焼き・焼きパイナップルの特別メニュー。入れる時間もばらばら。", note: "入れる時間もばらばら", extra: true,
      items: [
        { key: "wagyu", target: 9000, drop: 0 },
        { key: "egg", target: 6000, drop: 1000 },
        { key: "pineapple", target: 4000, drop: 2000 },
        { key: "bun", target: 5000, drop: 3000 },
      ],
    },
  ],

  // フライパンを取り出すキー（左から順に）
  KEYS: ["a", "s", "d", "f"],

  // カウントダウンの長さ（スタートを押してから焼き始めるまで）
  COUNTDOWN_MS: 3000,
  // 食材がフライパンに落ちるまでの動きの長さ。落ち終わった瞬間がその食材の焼き始め
  DROP_FALL_MS: 250,
  // 取り出した食材が、フライパンからお皿まで飛んでいく長さ
  PLATE_FLY_MS: 450,
  // 焼き始めてから経過時間を見せる長さ。そのあとは頭の中で数える
  SHOW_ELAPSED_MS: 1000,
  // 目標より この時間 遅れても取り出さないと、自動で焦げて終わる
  AUTO_BURN_MS: 4000,
  // 全部取り出してから結果画面に移るまで
  RESULT_DELAY_MS: 1400,

  // 判定
  PERFECT_MS: 50, // この範囲なら「ぴったり」
  SCORE_ZERO_MS: 1500, // ズレがこれ以上なら 0 点
  DONENESS_RANGE_MS: 1500, // 焼き色が最も生／最も焦げになるズレ

  // 平均点ごとの称号（上から順に判定）
  RANKS: [
    { min: 95, title: "神の体内時計", comment: "人間ばなれした時間感覚！" },
    { min: 85, title: "一流シェフ", comment: "お店に出せる焼き加減です。" },
    { min: 70, title: "腕のいいコック", comment: "あと少しで一流。" },
    { min: 50, title: "見習いコック", comment: "同時に数えるのはむずかしい。" },
    { min: 25, title: "まかない担当", comment: "食べられなくはない…かも。" },
    { min: 0, title: "焦げ職人", comment: "頭の中の時計が迷子です。" },
  ],

  // お客さんの感想（結果画面）
  //   いちばんズレた食材に文句を言い、うまく焼けた食材があればほめる。星の数は平均点から
  REVIEW: {
    GOOD_SCORE: 85, // この点数以上の食材はほめる
    BAD_SCORE: 70, // この点数より低い食材には文句を言う
    praise: {
      bun: "バンズがふんわり香ばしい！",
      patty: "パティが肉汁たっぷり！",
      cheese: "チーズのとろけ具合がちょうどいい！",
      bacon: "ベーコンがカリッとしてる！",
      wagyu: "和牛がとろける！これぞスペシャル！",
      egg: "目玉焼きの黄身がちょうどいい半熟！",
      pineapple: "パイナップルが甘くてジューシー！",
    },
    early: {
      bun: "バンズがまだ白っぽいかな…",
      patty: "パティの中がまだ赤いような…",
      cheese: "チーズが溶けきってなくて、かたい…",
      bacon: "ベーコンがふにゃっとしてる…",
      wagyu: "せっかくの和牛が生っぽい…",
      egg: "目玉焼きの白身がまだ透明…",
      pineapple: "パイナップルが冷たくてすっぱい…",
    },
    late: {
      bun: "バンズが焦げて苦い…",
      patty: "パティが焦げてカチカチ…",
      cheese: "チーズが流れ出して、べちゃべちゃ…",
      bacon: "ベーコンが真っ黒…",
      wagyu: "高級な和牛が焦げてる…もったいない…",
      egg: "目玉焼きのふちが焦げてカリカリ…",
      pineapple: "パイナップルが焦げて苦い…",
    },
    // 星の数（1〜5）ごとのしめの一言
    closing: ["", "もうこないからねー。", "次に期待します。", "まあまあかな。", "また来たいです。", "また絶対来ます！"],
  },

  // 色
  // ケチャップの赤とマスタードの黄色を中心にした、ハンバーガー屋さんの配色
  COLORS: {
    bg: 0x2a1311, // 壁（こげ茶がかった赤）
    tile: 0x34181a, // 壁のタイル
    ketchup: 0xd62828,
    mustard: 0xffc72c,
    cream: 0xfff3d6,
    paper: 0xfffaf0, // 注文票・レシートの紙
    ink: 0x2a1a14, // 紙に書く文字
    wood: 0x6b3f22, // カウンター
    woodTop: 0x9a6236,
    tray: 0xc62a26,
    star: 0xe39b00, // 紙の上の星（マスタードより濃くして読みやすく）
    skin: 0xf2c9a0, // お客さんの顔
    hair: 0x3a2418,
    shirt: 0x3f6fb5,
    stove: 0x3a3a40,
    pan: 0x1c1c20,
    panRim: 0x55555e,
    text: 0xfff6e8,
    sub: 0xbfae9c,
    accent: 0xffc72c, // マスタード
    early: 0x6fb7ff, // 早すぎ
    late: 0xff6b5b, // 遅すぎ
    perfect: 0x7ee08a,
  },
  FONT: ["Zen Kaku Gothic New", "Hiragino Sans", "Meiryo", "sans-serif"],
  // 看板・呼び出しに使う、丸くてポップな書体
  FONT_POP: ["Mochiy Pop One", "Zen Kaku Gothic New", "Hiragino Sans", "Meiryo", "sans-serif"],
  // 等幅フォント。最後の monospace だけに頼ると PixiJS の文字幅の計算がずれて文字が欠けるので、実在するフォントを並べる
  FONT_MONO: ["Chivo Mono", "Menlo", "Consolas", "DejaVu Sans Mono", "Courier New", "monospace"],

  // 音（周波数 Hz）
  BEEP_COUNT_HZ: 660,
  BEEP_START_HZ: 990,
  BEEP_DROP_HZ: 880, // エクストラで、あとから食材をフライパンに入れるとき
  POP_HZ: 520,
  BELL_HZ: [1319, 1047], // できあがりの呼び出し（ピン・ポーン）
  SOUND: {
    MASTER: 0.8, // 全体の音量
    SIZZLE: 0.05, // 焼いている間のジュージューの大きさ（フライパン1つぶん）
    CRACKLE: 0.12, // パチパチがはねる割合（1フレーム・フライパン1つあたり）
  },

  // 演出
  FX: {
    GREAT_MS: 200, // 取り出したときのズレがこれより小さければ「GREAT!」
    GOOD_MS: 500, // これより小さければ「GOOD」。それより大きいと「生焼け…」「焦げた！」
    // 結果発表の流れ（結果画面を開いてからのミリ秒）。ドラムロール → 称号をドン！ → 星を1つずつ → ファンファーレ
    RESULT_STAMP_MS: 1100,
    RESULT_STARS_MS: 1700,
    RESULT_STAR_STEP_MS: 200,
    // 紙吹雪の色
    CONFETTI: [0xd62828, 0xffc72c, 0x4caf50, 0x42a5f5, 0xffffff, 0xff8fb1],
    // 結果のお客さんの反応（星の数ごと。0番目は使わない）
    REACTIONS: ["", "ずーん…", "うーん…", "まずまず！", "おいしい！", "大絶賛！！"],
  },

  // タイトル画面のロゴ画像。読みこめないとき（ファイルを直接開いたときなど）は、文字の看板を描く
  LOGO_URL: "assets/logo.png",

  // ベストスコアの保存先（localStorage のキー）
  STORAGE_KEY: "simul-kitchen-best",
  // ハンバーガー図鑑の保存先（「レベルid-星の数」ごとに、作った回数・ベストの点数・称号・そのときの焼き加減）
  ZUKAN_KEY: "simul-kitchen-zukan",
  // 図鑑の段階。1つのメニューにつき3つ。平均点が min 以上なら、その段階のハンバーガーとして図鑑にのる
  ZUKAN_TIERS: [
    { stars: 1, min: 0, prefix: "ざんねんな" },
    { stars: 2, min: 50, prefix: "ふつうの" },
    { stars: 3, min: 85, prefix: "極上" },
    { stars: 4, min: 90, prefix: "至高の" },
    { stars: 5, min: 95, prefix: "伝説の" },
  ],
};
