---
name: flow-animation
description: "業務の As-Is と To-Be を左右のスイムレーンで動く図（HTML 1 枚、mp4 も可）にする。人が画面や紙へ歩き、AI・RPA の処理は光が流れ、工数が積み上がる。「業務フローをアニメーションに」「動く図にして」「As-Is To-Be を可視化」などで起動。静止した図で足りるなら使わない。"
allowed-tools: Read, Write, Edit, Glob, Grep, Bash(node *), Bash(open *), Bash(mkdir *), Bash(ls *), Bash(cp *)
---

> 配布版の注意: 本文の `~/.claude/skills/flow-animation/` は、このスキルが置かれているフォルダ（起動したときに示される Base directory）に読み替える。`npx skills add` で入れた場合はそのままで動く。

# flow-animation — 業務の As-Is／To-Be を動く図にする

エンジン（`template/flow-template.html`）とシナリオ（`const SCENARIO = {...}` だけの JS）を分け、
シナリオを書いて build すると、ブラウザで開くだけで動く HTML が 1 枚できる。
業務フローの試作を元にテンプレート化したもので、`scenarios/starter.js` を複製して使う。

```
~/.claude/skills/flow-animation/
├── SKILL.md
├── template/flow-template.html   # エンジン（CSS＋JS）。業務ごとには触らない
├── scenarios/
│   └── starter.js                # 雛形（ライフライン申込）。複製して使う
├── scripts/
│   ├── build.mjs                 # シナリオを検証して HTML にする
│   ├── check.mjs                 # ヘッドレス Chrome でエラー・静止画・数値・字幕を確かめる
│   ├── render-video.mjs          # mp4 にする
│   └── lib/                      # validate.mjs（静的検証）、browser.mjs（puppeteer・ffmpeg の探索）
└── reference/
    ├── scenario-spec.md          # SCENARIO の全項目
    └── visual-grammar.md         # 見せ方の決まりと配置のコツ
```

## 成果物の置き場所

作業中のプロジェクトのフォルダに置く（例: `<task>/flow/`）。スキル本体（~/.claude/skills）には置かない。

```
<task>/flow/
├── scenario.js        # 業務の記述（真実源。直すのはここだけ）
├── <name>.html        # build の出力（配布物。これ 1 枚で動く）
└── captures/          # check の静止画・check.json、render-video の mp4
```

## 手順

### 1. 業務を 4 つの要素に落とす（コードを書く前）

ユーザーの説明・要件定義・ヒアリングから、次の表を作って確認する。ここが曖昧なまま座標を書き始めない。

| 要素 | 問い | SCENARIO の場所 |
|---|---|---|
| 行（担い手） | 誰が／何が動くか。相手側・担当者・AI／RPA・データ・外部／基幹 の 4〜6 行 | `rows` |
| 業務（流れ） | 何が、どのくらいの頻度で発生するか | `flows` |
| 場所 | 机・Excel・紙・基幹・外部サイト・AI・Salesforce など、情報が置かれる／処理される箱 | `cols[].nodes` |
| 手順 | 業務ごとに、どの場所でどんな作業が何秒か。分岐（例外・差し戻し）はどこで何 % か | `cols[].plans` |

左右の列は「同じ業務が同じ時刻に発生する」ので、左右の差は手順の違いだけで出る。
頻度・秒数は画面上のイメージでよいが、**左右で同じ業務の発生頻度は共通**（flows は 1 つ）。

### 2. シナリオを書く

```bash
mkdir -p <task>/flow/captures
cp ~/.claude/skills/flow-animation/scenarios/starter.js <task>/flow/scenario.js
```

`starter.js` を書き換える。項目は `reference/scenario-spec.md`、配置の数値は `reference/visual-grammar.md` を見る。
最初は **左の列だけ**を書いて動かし、見た目が決まってから右の列を書くと手戻りが少ない。

手順の 6 種類（1 つの手順に 1 種類だけ）:

| 書き方 | 意味 |
|---|---|
| `{ fly: 'a>b' }` | 線 a→b の上を情報（光の点）が流れる。`edges` に同じ from→to が要る |
| `S('desk', '吹き出しの文', [0.3, 0.4], { screens: 3 })` | 担当者がその場所へ歩いて作業する。机以外なら往復が工数に入る。`screens` は開く画面の数（既定 1） |
| `{ sys: 'ai', t: [0.4, 0.6], chips: ['x_a'] }` | システムが処理する。場所に `cap`（同時処理数）が必須。`chips` は光らせるチップ id |
| `{ branch: 0.2, at: 'sf', popup: '…', steps: [...] }` | 確率で `steps` を差し込む（例外。琥珀色） |
| `{ error: 0.08, at: 't2', popup: '…', steps: [...] }` | 確率で `steps` を差し込む（食い違い・差し戻し。赤く光る） |
| `{ done: 'sf', log: ['h_mail'] }` | そこで完了（緑のリング）。`log` はハブのチップを光らせる |

### 3. build（静的検証つき）

```bash
node ~/.claude/skills/flow-animation/scripts/build.mjs <task>/flow/scenario.js <task>/flow/<name>.html
```

参照切れ・`cap` 漏れ・画面に収まらない・同じ from→to の線の重複などは **エラーで止まる**。
「注意」は見た目の崩れやすさ（ラベルが長い・場所がはみ出す・重なる）。原因を直してから進む。

### 4. check（必ず画像を自分の目で見る）

```bash
node ~/.claude/skills/flow-animation/scripts/check.mjs <task>/flow/<name>.html <task>/flow/captures/<name> 8,20,40
```

標準出力にエラー・各時刻の数値・出た字幕の一覧が出る。静止画 3 枚を Read で開き、次を確かめる:

- [ ] 線がノードや別の線のラベルを横切っていない（`labelPos`・`fromDx`・`toDx` で避ける）
- [ ] 吹き出し・ポップアップが隣の列や画面の端で切れていない
- [ ] 担当者の歩く道（薄い点線）が箱を突き抜けていない。突き抜けるなら `walk.corridorRow` か場所の `x` を変える
- [ ] 左右で「同じ業務」が同じ色で見える。左右の色は列の `color`（既定 琥珀／水色）
- [ ] 未処理が机に積み上がる（左）／積み上がらない（右）の対比が 20 秒時点で出ている
- [ ] 字幕が出来事の順に出ていて、画面の幅（全角 60 字程度）に収まっている
- [ ] 数値が「画面上のイメージ」であることが `note` に出ている

直したら 2〜4 を繰り返す。ユーザーに見せるときは `open <task>/flow/<name>.html`。

### 5. 動画（任意）

```bash
node ~/.claude/skills/flow-animation/scripts/render-video.mjs <task>/flow/<name>.html <task>/flow/captures/<name>.mp4 45
```

1280×720・30fps。Slack や資料に貼るときに使う。

### 6. README

`<task>/README.md` に、題材・出典・左右の違いの要点・数値はイメージである旨・成果物のパスを書く。

## 再生の操作（配布先に伝える）

- 開くだけで再生。Space で一時停止、0.5x／1x／2x、最初から
- URL 引数: `?speed=2` 速さ、`?autoplay=0` 止めた状態で開く
- 画面は 1280×720 を窓に合わせて縮尺する（文字は常に同じ比率）

## 守ること

- **エンジン（template）は業務ごとに触らない。** 足りない表現が要るなら template を直して全シナリオで build し直し、`scenarios/starter.js` が同じ数値で動くことを check で確かめる
- **数値は根拠を書く。** 頻度・秒数は要件定義や聞き取りから置き、根拠が無い数値は「イメージ」と注記する。実測のように見せない
- **To-Be でも人の仕事を消さない。** 例外の確認・判断・メールの下書き確認は右の列にも手順として残す
- **メールや紙は To-Be でもなくならない。** 入口は今までどおりにして「受け取り方が変わる」ように描く
- **左右で同じ場所は同じ id・同じ x に置く**（業者・オーナー・机など）。見比べやすい
- 1 枚に業務は 3〜5 本、行は 4〜6 行まで。それ以上は別の図に分ける

## 困ったとき

| 症状 | 原因と直し方 |
|---|---|
| build で「場所 ○ に cap が無い」 | `sys` の場所に `cap: 10` などを足す。無いと永久に待つ |
| 情報が机の前で止まり続ける | その列に `kind: 'desk'` が無い、または担当者が全員作業中（`agents` を増やすか秒数を減らす） |
| 担当者が箱を突き抜けて歩く | `walk.corridorRow` を AI の行にする／タイルの間隔（`step`）を 10px 以上あける |
| ラベルが線に重なる | `labelPos: [x, y]` と `anchor: 'start' / 'end'` で動かす |
| 右の列が速すぎて何も見えない | `flySpeed` を下げる（既定 300。左 220／右 520 が目安）、`sys` の秒数を 0.4〜0.6 に |
| 工数パネルが潰れる | 行が多い。`grid.rowH` を小さくする（6 行なら 78）か `effort: false` |
| check で `window.__frame が無い` | build した HTML でない、または読み込み時に例外。標準出力のエラー欄を読む |
| puppeteer が見つからない | `npm i -g puppeteer` か `PUPPETEER_PATH=<puppeteer.js の絶対パス>` |

## 由来

- algomaster.io のアニメーションの見せ方を Gemini で分析した試作を元に、2026-11-01 にテンプレート化した。
