# SCENARIO の全項目

シナリオは素の JavaScript。`const SCENARIO = { ... }` を 1 つ定義する（`export` や `import` は使えない。build が HTML に埋め込むため）。
ヘルパー（`const S = ...` など）は同じファイルに書いてよい。座標の単位は px、時間は「画面上の秒」。

## 画面全体

| 項目 | 必須 | 既定 | 意味 |
|---|---|---|---|
| `title` | ○ | | 左上の見出し |
| `pageTitle` | | `title` | ブラウザのタブに出る題名 |
| `note` | | 空 | 右下の注記。「※動き・時間はイメージ（実測ではない）」を推奨 |
| `legend` | | なし | 右上の凡例。`{ who: true, text }` で人型、`{ color, text }` で点 |
| `stage` | | `{ width: 1280, height: 720 }` | 画面の大きさ。変えない |
| `grid` | | `{ top: 112, rowH: 90 }` | 行の始まりの y と 1 行の高さ。6 行なら `rowH: 78`、4 行なら `100` |
| `trailLength` | | 8 | 光の尾の長さ（コマ数） |
| `tagEvery` | | 3 | 何件に 1 件、光の点に業務名を添えるか。0 で無し |
| `walkColor` | | `#6b7280` | 工数の内訳で「行き来」に使う色 |
| `effort` | | `{ label: '人の工数', sub: '…', minSeconds: 45 }` | 下の工数パネル。`false` で出さない。`minSeconds` はタイムラインの横軸の最短秒 |
| `captionHold` | | 3.8 | 1 本の字幕を出しておく秒 |
| `icons` | | なし | 追加のアイコン。`{ 名前: '<path d="..."/>' }`（24×24 の stroke。fill は使わない） |
| `walk` | | 自動 | 担当者の歩く横の通路。下の「歩く道」を見る |

## rows（行＝担い手）

上から順に並ぶ。`id` は英数字。

```js
{ id: 'staff', label: '担当者 2 名', sub: '社員 1・派遣 1', color: '#f5a524' }
```

| 項目 | 意味 |
|---|---|
| `label` / `sub` | 左の帯の見出しと小見出し |
| `color` | 帯の色。相手側 `#8b949e`、担当者 `#f5a524`、AI `#a78bfa`、データ `#60a5fa`、外部 `#34d399` が標準 |

標準の並び: 相手側 → 担当者 → AI・RPA → データ → 外部・基幹。担当者の行の下に AI の行があると、歩く通路に使える。

## flows（業務）

同じ業務が全列で同じ時刻に発生する。

```js
{ id: 'report', label: '集金報告書', color: '#f5a524', every: 2.1, offset: 0.3 }
```

| 項目 | 意味 |
|---|---|
| `every` | 発生間隔（秒）。主役の業務 2〜2.5、たまの業務 5〜9 |
| `offset` | 最初の発生時刻。業務ごとにずらすと最初の数秒が見やすい |
| `color` | 工数の内訳・タイムラインの色。光の点の色は列の `color` で決まる（左右の見比べ用） |

ある列にだけある業務（例: 一元管理後だけの CSV 出力）は、その列の `plans` にだけ書く。

## cols（列）

```js
{ id: 'asis', left: 144, width: 556, badge: 'As-Is', title: 'いま（分散）', color: '#f5a524', seed: 7,
  flySpeed: 220, walkSpeed: 520, wear: true,
  agents: [{ name: '社員' }, { name: '派遣' }],
  empty: [{ row: 'auto', x: 330, dy: -24, text: 'AI・RPA なし' }],
  nodes: [...], edges: [...], plans: {...} }
```

| 項目 | 既定 | 意味 |
|---|---|---|
| `left` / `width` | 必須 | 列の左端と幅。2 列なら `144/556` と `712/552`。列の中の x は列の左端が 0 |
| `badge` / `title` | | 見出しのピルと題名 |
| `color` | 左 `#f5a524`、右 `#22d3ee` | 光の点・線・見出しの色 |
| `seed` | `7 + 列番号 × 4` | 乱数の種。同じ種なら同じ動き（動画の撮り直しに便利） |
| `flySpeed` | 300 | 線の上を流れる速さ（px/秒）。人の列は 220、AI の列は 520 |
| `walkSpeed` | 520 | 担当者が歩く速さ |
| `wear` | true | 歩いた道を薄く残す（往復が多い道が濃くなる）。`false` で消す |
| `agents` | 机があれば `[{ name: '担当者' }]` | 担当者。`seat: { dx, dy }` で机の中の席をずらせる（既定は机の中央 +18 から 64px 刻み） |
| `empty` | | 「AI なし」などの空の注記。`row` と `x`、`dy` で上下 |

### nodes（場所）

```js
{ id: 'sf', row: 'data', x: 240, w: 420, h: 58, label: 'Salesforce', sub: '…', kind: 'hub', icon: 'cloud', cap: 40,
  chips: [{ id: 'x_shukin', label: '集金分析' }, { id: 'h_mail', label: 'メール', mail: true }] }
```

| 項目 | 既定 | 意味 |
|---|---|---|
| `id` | 必須 | 列の中で一意。左右で同じ場所は同じ id にする |
| `row` / `x` | 必須 | 置く行と、列の中の中心 x |
| `w` / `h` | 110 / 54 | 箱の大きさ。机は `230×64`、ハブは `420×58`、タイルは `58×54`〜`70×54` |
| `label` / `sub` | | 見出しと小見出し（1 行。長いと箱からはみ出す） |
| `kind` | `source` | 見た目と役割。下の表 |
| `icon` | | `building home desk person spark robot cloud sheet doc db monitor mail phone fax check clock truck` |
| `cap` | | 同時に処理できる数。`sys` の手順で使う場所に必須 |
| `chips` | | 箱の中の小さな札。文字列か `{ id, label, mail }`。id を付けると `sys.chips`・`done.log` で光らせられる |
| `paper` | | タイルを紙の見た目（書類アイコン・灰色）にする |
| `stand` | | 担当者が立つ位置のずれ `{ dx, dy }`（既定は箱の上 10px） |

| kind | 使い方 | 見た目 |
|---|---|---|
| `source` | 相手側（業者・オーナー・入居者）。情報の出入口 | 既定の箱 |
| `desk` | 担当者の机。列に 1 つだけ。担当者の席と未処理の山がここに出る | 琥珀の枠 |
| `tile` | Excel・紙などの小さな置き場。横に並べる。担当者が上に立って作業する | 緑のシート印の小箱 |
| `store` | 外部サイト・基幹など、人が見に行く場所。`chips` を付けると作業の進みで順に光る | 灰色のアイコン |
| `system` | 基幹・CSV の受け口など、情報が自動で届く場所 | 青いアイコン |
| `hub` | Salesforce など一元管理の箱。`chips` に id を付けて、何が入ったかを光らせる | 青いグラデーション |
| `ai` | AI・RPA。`chips` が処理の進みに合わせて順に光る | 紫のグラデーション |
| `sink` | 完了の受け口（「受付・開通」など） | 緑のアイコン |

### edges（線）

```js
{ from: 'vendor', to: 'desk', fromSide: 'b', toSide: 'r', fromDx: 0, toDx: -14, kind: 'exception',
  label: 'メール＋PDF', labelPos: [338, 104], anchor: 'start', speed: 200 }
```

| 項目 | 既定 | 意味 |
|---|---|---|
| `from` / `to` | 必須 | 場所の id。同じ from→to は 1 本だけ（手順は `'from>to'` で指す） |
| `fromSide` / `toSide` | `r` / `l` | 箱のどの辺から出て、どの辺に入るか。`l r t b` |
| `fromDx` / `toDx` | 0 | 辺の上での位置のずれ。上下の辺なら x 方向、左右の辺なら y 方向 |
| `kind` | | `exception`（例外。流れると琥珀）、`loop`（差し戻し。流れると赤） |
| `label` | | 線の説明。短く（12 字まで） |
| `labelPos` / `anchor` | 自動 | ラベルの座標と `start / middle / end`。自動は一番長い区間の中央 |
| `speed` | 列の `flySpeed` | この線だけの速さ |

線は直角の配線で引かれる。縦→縦 は中間の高さで折れ、横→横 は中間の x で折れ、縦→横 は 1 回折れる。

### plans（手順）

業務 id ごとに手順の配列。1 つの手順は次のどれか 1 種類。

| 手順 | 項目 |
|---|---|
| `{ fly: 'a>b' }` | 線 `a>b` を流れる |
| `{ staff: '場所', label: '吹き出し', t: [最短, 最長], screens: 1 }` | 担当者が行って作業。`S()` ヘルパーで短く書く |
| `{ sys: '場所', t: [最短, 最長], chips: ['id'] }` | システムが処理。場所に `cap` が要る |
| `{ branch: 確率, at: '場所', popup: '文', steps: [...] }` | 確率で `steps` を差し込む（例外） |
| `{ error: 確率, at: '場所', popup: '文', steps: [...] }` | 確率で `steps` を差し込む（食い違い。赤） |
| `{ done: '場所', log: ['id'] }` | 完了。`log` はチップを光らせる |

動きの決まり:

- `staff` が続くと、担当者は机に戻らず次の場所へ歩く。`staff` 以外の手順に移るとき机に戻る
- 手が空いた担当者が、未処理の古いものから受け取る。全員作業中なら机に未処理として積まれる
- `sys` は `cap` の数まで同時に処理し、超えた分は箱の上で待つ
- 最初の手順が `staff` のときは、情報は机に現れる（例: 定期的な確認作業）
- `branch`/`error` の `steps` の中に `done` を書くと、そこで完了して後の手順は実行しない

## captions（字幕）

画面の下に 1 本ずつ、`captionHold` 秒ずつ出る。同じ `key` は 1 回しか出ない。出す条件は 1 つ。

```js
{ key: 'start', at: 0.05, text: '…' }                                           // 時刻
{ key: 'a-err', on: { col: 'asis', flow: 'report', type: 'error' }, text: '…' }  // 出来事（flow は省略可）
{ key: 'a-queue', inbox: { col: 'asis', min: 4 }, text: '…' }                   // 未処理が min 件以上
{ key: 'summary', at: 28, text: ctx => `いま ${ctx.col('asis').effort.toFixed(0)} 秒 …` }  // 関数なら毎コマ更新
```

`on.type` は `complete`（完了）・`branch`（例外）・`error`（食い違い）。
`ctx.col(id)` は `{ effort, work, walk, done, screens, inbox, workOf(flow) }`、`ctx.time` は経過秒。

字幕は全角 60 字までに収める。最初の 1 本は「左右で何が違うか」を一言で、最後は数値のまとめにすると伝わる。

## 歩く道（walk）

担当者は 席 → 横の通路 → タイルの隙間 → 目的地 の順に縦横で歩く。

| 項目 | 既定 | 意味 |
|---|---|---|
| `walk.corridorRow` | 机の行の次の行（それがタイルの行なら机の行の下端） | 横に移動する通路の行 |
| `walk.corridorOffset` | 16 | 通路の行の中心からのずれ |

タイル（`kind: 'tile'`）の間と両端が隙間になる。タイルは 10px 以上あけて並べる。

## 検証・録画用の仕掛け

- `?capture=1` で開くと自動では進まず、`window.__frame(秒)` で 1 コマ進む（check・render-video が使う）
- `window.__state()` で時刻・字幕・列ごとの数値が取れる
- `?speed=2`、`?autoplay=0` は配布先でも使える
