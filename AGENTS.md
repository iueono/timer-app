git flow init -d
git push -u origin develop

## ファイル構成

```
timer-app/
├── index.html      骨組み（画面の部品だけ。見た目と動きは別ファイル）
├── style.css       見た目（色・レイアウト・アニメーション）
├── js/
│   ├── config.js   設定（初期時間、+1分の量、入力の最大値、チャイムの音など決まった値）
│   ├── clock.js    時間の計算（タイマー・ストップウォッチの状態、残り時間や経過時間の計算、時間の文字づくり）
│   ├── draw.js     描画（数字・リング・目盛り・ボタンの文字・ラップ一覧・タブの切りかえ・タブのタイトル）
│   └── main.js     動き（ボタン・キーボード・タブの操作、チャイムを鳴らす、くり返し処理）
├── README.md
└── AGENTS.md
```

## 各ファイルの決まり

- `index.html` には `<style>` や `<script>` の中身を書かない。CSS は `style.css`、JS は `js/` に書く。
- JS は次の順で読み込む（あとのファイルが前のファイルを使うため）：
  `config.js` → `clock.js` → `draw.js` → `main.js`
- `config.js` は値を持つだけ。処理は書かない。
- `clock.js` は画面（`document`）に触らない。時刻は `Date.now()` を直接呼ばず、引数 `now` で受け取る。
- `draw.js` は画面を書きかえるだけ。タイマーやストップウォッチの状態は変えない。
- `main.js` は操作を受けて、`Clock` で状態を変え、`Draw` で描き直す。
- `index.html` をブラウザで直接開いて動くように、`type="module"`（ES モジュール）は使わない。
