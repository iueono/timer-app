git flow init -d
git push -u origin develop

# 同時調理キッチン（時間の概念を表現する、ブラウザで動くアプリ）

## 技術要件

- 言語は JavaScript を使う
- 表示はすべて PixiJS で描く。ほかの表示ライブラリは使わない
- PixiJS は `index.html` で、版を固定した CDN の URL から読み込む（いまは 8.23.0）
- 時間は `performance.now()` と、キー・クリックの `event.timeStamp`（同じ基準）で測る。`setInterval` で数えない
- Live Server で開いて動くこと

## Git の進め方

- ブランチの操作は git flow コマンドで行う
- main と develop に直接コミットしない
- 機能は feature start / finish で作る。finish には `--no-ff` を付ける
- リリースは release start / finish で行う。タグは `1.0.0` の形にする
- push するときは、タグも送る

## ファイル構成

```
timer-app/
├── index.html      骨組み（PixiJS と js/ のファイルを読み込むだけ）
├── style.css       見た目（ページ全体を PixiJS の画面にする）
├── assets/
│   ├── logo.png    タイトル画面のロゴ画像
│   └── bgm.m4a     メニュー画面の BGM
├── js/
│   ├── config.js   設定（レベルのレシピと焼き時間、食材をフライパンに入れる時刻、判定の基準、称号、色、文字、音）
│   ├── clock.js    時間の計算（ラウンドの状態、取り出した時刻とズレ、点数、結果のまとめ）
│   ├── draw.js     描画（PixiJS でタイトル・キッチン・結果の画面と食材を描く）
│   └── main.js     動き（PixiJS の準備、キー・クリックの操作、音、画面の切りかえ、くり返し処理）
├── tests/
│   └── clock.test.js  clock.js のテスト（node --test tests/clock.test.js）
├── README.md
└── AGENTS.md
```

## 各ファイルの決まり

- `index.html` には `<style>` や `<script>` の中身を書かない。CSS は `style.css`、JS は `js/` に書く。
- JS は次の順で読み込む（あとのファイルが前のファイルを使うため）：
  PixiJS → `config.js` → `clock.js` → `draw.js` → `main.js`
- `config.js` は値を持つだけ。処理は書かない。
- `clock.js` は画面（`document`）に触らない。時刻は `performance.now()` などを直接呼ばず、引数 `now` / `t` で受け取る。
- `draw.js` は画面を書きかえるだけ。ラウンドの状態は変えない。押せる部品は作って返し、操作の受けつけは `main.js` が行う。
- `main.js` は操作を受けて、`Clock` で状態を変え、`Draw` で描き直す。
- `index.html` をブラウザで直接開いて動くように、`type="module"`（ES モジュール）は使わない。
