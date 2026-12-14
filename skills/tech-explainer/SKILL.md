---
name: tech-explainer
description: 技術や仕組み（RAG・ベクトル・グラフ・キュー・認証など）の「動く解説動画」を作る。algomaster.io の Interactive Animations のように、箱・矢印・数・棒が動いて仕組みが目で追える 1920×1080 の mp4（声つき）と、操作できる HTML を出す。図の型 28 種（Git のツリー・ER 図・BPMN のスイムレーン・フローチャート・シーケンス図・構成図・状態遷移図・比較表・時間軸など。表し方は ai-slide-gen の tech に合わせる）をデータで並べて動かせる。「解説動画を作って」「仕組みを動画で」「algomaster 風に」「いつものサイトを参考に動画」「Git のツリーを動画で」「ER 図を動かして」などで起動。業務の As-Is/To-Be は flow-animation、スライドは ai-slide-gen。
---

# tech-explainer — 動く技術解説動画

手本は **algomaster.io の Interactive Animations**（https://algomaster.io/animations 。「いつものサイト」）。要素が**動く**ことで仕組みを見せる。色の切り替えだけのスライドにしない。

## 初めて使うとき（作った人と同じに出るか確かめる）

**初めて使うとき・Mac や Chrome を替えたときは、先に doctor を流す**（約 15 秒。費用なし）:

```bash
node <skill>/scripts/doctor.mjs            # NG が 1 つでもあれば終了コード 1。--offline で ElevenLabs に問い合わせない
```

Node（22 以上）・ffmpeg・ffprobe・puppeteer・Chrome・声の設定と ElevenLabs の鍵（値は出さない。有る無しと置き場所・声の category）を確かめ、見本（`examples/figures` の 28 場面）を一時のフォルダで build・check して DOM の問題 0 件を見る。そのうえで、Chrome が実際に描いた字体と、同梱の基準の静止画（`examples/baseline/` の 4 枚。作った人の Mac で撮ったもの）との画素の違いを出す。違えば、違う画素の割合・場所と、差を明るくした画像（`diff-<名前>.png`）を出す。

同じに出るための決まり:

| もの | 決まり | 違うとどうなるか |
|---|---|---|
| Chrome | `/Applications`（か `~/Applications`）の **Google Chrome** を自動で使う。別の Chrome は `PUPPETEER_EXECUTABLE_PATH` | 版が違うと字の縁が少し変わる（Chrome 147・156 で撮っても違う画素は 0.01% 以下。doctor は「ほぼ同じ」） |
| 字体 | macOS の **ヒラギノ角ゴシック（Hiragino Sans）**、等幅は Menlo。どの Mac にも入っている | ヒラギノの無い環境（Windows・Linux）では別の字体で描き、字の形と幅・箱の大きさ・折り返しが変わる（字体を替えると違う画素 3〜4%・DOM の問題 100 件）。**Mac で作る** |
| 声 | スキルの `voices.json`（harune・yusuke）。ElevenLabs の Voice Library の公開の声（category professional）で、ほかの人の鍵でも同じ voiceId・モデル（eleven_v4）・設定で読む。`~/.config/tech-explainer/voices.json` に同じ名前の声を書くと、その声だけ丸ごと置き換える | 手元の設定が同梱と違うと、ほかの人とは違う声になる（doctor が「同梱と違う声」と出す）。Voice Library の声は**無料のプランの鍵では API で使えない**（有料のプランが要る）。声の持ち主が公開をやめても、使ったことのある人は告知の期間（この 2 つは 730 日）は使える |
| ElevenLabs の鍵 | **会社の共有の鍵を使う**（有料のプランの鍵。管理者からもらう。個人の無料のプランの鍵では Voice Library の声を API で使えない）。探す順は、環境変数 `ELEVENLABS_API_KEY` → `ELEVENLABS_ENV_FILE` で指したファイル・スキルの `.env` の `ELEVENLABS_API_KEY=` の行 → 保存済み（macOS はキーチェーン `classlab-skills`）。どこにも無ければ、声を作るときに OS のダイアログ（伏せ字）で受け取って保存する（classlab-skills のほかのスキルと同じ）。チャットでは受け取らない。置くならダイアログ（キーチェーン）か環境変数がよい（スキルのフォルダの `.env` は AI がフォルダを読むときに目に入ることがある）。入れ直すときは `security delete-generic-password -s classlab-skills -a ELEVENLABS_API_KEY` | 声なしの動画は鍵なしで作れる。doctor は鍵が無効（401）なら NG、権限の足りない鍵・自分のライブラリに無い声は注意（合成で確かめる） |
| ffmpeg・ffprobe | voice・render・narrate-mix・doctor とも `TE_FFMPEG`・`TE_FFPROBE` → `/opt/homebrew/bin` → `/usr/local/bin` → PATH（`brew install ffmpeg`） | 無いと声と mp4 を作れない |
| puppeteer | `npm i -g puppeteer`（`PUPPETEER_PATH` → 決まった置き場所 → `npm root -g` の順に探す） | 無いと check・render ができない |

engine を直して絵が変わったとき（作る人だけ）は、`node scripts/doctor.mjs --update-baseline` で基準の静止画と `examples/baseline/meta.json`（撮った Chrome の版・字体）を撮り直し、一緒に commit する。

## 最初に読むもの

| ファイル | いつ |
|---|---|
| `references/pedagogy.md` | 構成を考える前に必ず。理解が深まる 5 つの問い |
| `references/motion-grammar.md` | 場面を描く前に必ず。動きと伝えることの対応・画面の割り方 |
| `engine/engine.js` の先頭のコメント | 場面ファイル（scenes/*.js）を書くとき。部品・状態・動き（motion）の API |
| `references/gemini-motion-*.md` | 手本の動きの細部を知りたいとき（録画を Gemini で分析した結果） |
| `examples/rag/`・`examples/demo/` | 見本の場面（RAG の 8 場面、全部の動きの部品を使う見本） |
| `references/expression-patterns.md`・`examples/figures/` | 図の型 27 種（tree・gitgraph・erd・hierarchy・arch・swimlane・flowchart・state・table・delta・options・contrast・hub・flow・cycle・dfd・overview・sequence・gantt・timeline・chart・numbers・funnel・pyramid・matrix・screen・venn）のデータの形・既定の動き・元の絵と、見本 28 場面（01〜28。02 は部品の見本）。型を作る・足すときの約束は `engine/figures/README.md`（テストは `node --test <skill>/tests/`） |

## 作品のフォルダ

```
<作品>/
├── explainer.json   # { "name": "題｜シリーズ", "theme": "tech|podcast|dark", "total": 8, "voice": "harune" }
├── readings.json    # 読みの辞書（{ "RAG": "ラグ" }）。英字・記号・小数は必ず読みを当てる。字幕・reading:・扉の読みのどれにも当たり、英字が残ると voice.mjs が止まる（英字のまま読ませる語は explainer.json の "allowLatin"）
├── scenes/NN-*.js   # 1 ファイル 1 場面（00 は冒頭カード）
├── narration/       # voice.mjs が作る声（NN-SS-hash.mp3）と timing.json
└── captures/        # build・check・render の出力
```

## 進め方

1. **聞き取る**（1 回でまとめて）: 読み手（社内のエンジニアか・一般か）、何を理解してほしいか、例に使う題材（実物のシステムがあればそれ）、色（tech／podcast／dark）、声（harune／yusuke／声なし）、途中で確認するか最後にまとめて見るか
2. **手本を見る**: algomaster.io の近いアニメーションを探す（`/animations/ai-ml` など。Premium〈有料〉は見ない）
   - 字幕とステップ: `node scripts/reference-steps.mjs <url> <出力dir>`（steps.json と各ステップの静止画）
   - 動き: `node scripts/reference-record.mjs <url> <出力.mp4>` で再生を録画 → Gemini に見せる（ai-gateway-llm スキル〈classlab-skills の同じリポジトリ。スキルのフォルダで一度 `npm install`〉の `scripts/llm.mjs ask "<観察と推測を分けて動きを分析>" --model google/gemini-3.1-pro-preview --file <mp4>`）
   - どちらも Chrome は Mac の標準の場所の Google Chrome を自動で使う
3. **構成**: `references/pedagogy.md` の 5 つの問いを、概念ごとに場面かステップに割り当てる。1 つの話題を最後まで追い、章ごとに前のやり方の困りごとを次で直す。実物の事実（名前・数・引数）はコードや資料で確かめる
4. **場面を描く**: `scenes/NN-*.js`。合う図の型（Git のツリー・ER 図・構成図・スイムレーンなど。`references/expression-patterns.md` の表）があれば `figures` で並べて `reveal`・`trace` で動かし、合わなければ今までどおり箱・線・動きで自由に描く（大きさは既定で置き場所に合わせて自動〈`size: 'auto'`。`'fixed'` や倍率でも指定〉、保管所の形は `storeShape: 'cylinder' | 'open'` など、資料によって変わるものは型の設定で選ぶ。**型に縛られない**。型に合わせて中身を曲げない。型の箱も `edit`・`omit`・自分の箱と線で直せ、抜けるときは `scripts/expand.mjs`）。資料によって変わるものは図ごとに書く: 大きさは `size`（既定 `'auto'`＝area に入るまで箱も字も一律に大きく〈1.6 倍・字 56px まで。字と枠の余白・型の形〈段差・表の幅のそろい・丸〉を崩す倍率は使わない〉、`'fixed'`＝型の並べたまま、数＝倍率）、保管所の形は `storeShape: 'cylinder' | 'open'`（swimlane・dfd・arch）。線の横の字（labelPos）は 24px。動きは `motion`（move・pop・grow・count・reorder・ripple・type・packet など）で、1 ステップの中で順に起こす。大きな作品は場面ごとに担当（サブエージェント）へ分ける（engine と他の場面は触らせない）
5. **確かめる**: `node scripts/build.mjs <作品> --scene NN`（→ `<作品>/captures/scene-NN.html`。「エラー」が出たら直す。「箱が小さいかもしれない」「帯に近い」の注意も見る）→ `node scripts/check.mjs <作品>/captures/scene-NN.html --out <作品>/captures/check-NN/`（DOM の問題 0 件。「余白が足りない」と「動きの途中」も含む）→ 静止画を Read で全部見る。動きは `node scripts/render.mjs <作品>/captures/scene-NN.html --out /tmp/sNN.mp4` を撮り、`ffmpeg -ss <秒> -i … -frames:v 1` で途中のコマを抜いて見る。`node scripts/same-frame.mjs <html>` で時刻だけで決まることを確かめる
6. **絵コンテを見せる**: 静止画の一覧（`node scripts/sheet.mjs <出力.png> <png…>`。sharp は Codex に同梱のものを自動で探す。無ければ `scripts` で `npm install sharp`）と、場面の短い mp4。**文字の表だけで了承を取らない**。user が「最後にまとめて見る」と言ったら途中の確認は挟まない
7. **声**: `node scripts/voice.mjs <作品> --dry`（読みの確認・費用なし）→ `node scripts/voice.mjs <作品>`（ElevenLabs。同じ文は作り直さない。`narration/timing.json` に長さ。新しく作る行が 20 行を超える・前に作った声の半分より多くが作り直しになるときは合成の前に止まる。`--max-chars <字>` は、--dry の字数と概算の費用〈字数 × 1 字あたりの単価〉を user に見せて承認を得てから付ける〈loop でも。Claude が自分の判断で付けない〉。20,000 字の固い上限を超えるのは `TE_MAX_CHARS_HARD=<字>` を付けたときだけ）。build は timing.json を読み、各ステップを「声＋前 0.3 秒＋後 0.7 秒」（場面の最後のステップは後 1.2 秒）まで自動で延ばす。章の扉の bridge の声は timing.json の step 0。字幕・bridge・ステップの数を変えたら voice.mjs をやり直す。--dry の最後の「聞いて確かめる行」（エージェント ラグ のようにカタカナ語を空白でつないだ所。v4 は書き方・タグ・設定では防げず、英語の発音で読むことがある）は合成の後に聞き、英語に聞こえたら `--reroll 08-6` でその行だけ作り直す（なぜ・readings.json の書き方は `references/voice-pronunciation.md`）
8. **mp4**: `node scripts/build.mjs <作品>`（全場面 → `<作品>/explainer.html`）→ `node scripts/narrate-mix.mjs <作品>/explainer.html`（声を各ステップの頭＋0.3 秒に置いた `captures/narration.wav`。はみ出しは注意が出る）→ `node scripts/render.mjs <作品>/explainer.html --audio <作品>/captures/narration.wav`（1920×1080・30fps）
9. **出来を確かめる**: 全編の mp4 を Gemini（ai-gateway-llm）に見せ、「何が動いて何を伝えているか」「字幕と声と動きがずれていないか」を確かめる

## 落とし穴

- Chrome が見つからない・起動できない: Google Chrome を `/Applications` に入れる（別の Chrome は `PUPPETEER_EXECUTABLE_PATH`）。doctor で確かめる
- build がエラーで止まると、check は古い HTML を撮る。build の出力の「エラー」を必ず見る
- 担当の報告にある値（引数名・数字）は確かめ直す
- 字幕は 1 行 34 字・2 行まで。字幕＝読み上げなので、話し言葉の「です・ます」
- 字が枠に付く・箱が詰まる: check の「余白が足りない」を 0 件にする（字と枠 左右 16px・上下 10px、箱と箱は厚みを含めて 24px＝座標で 32px、帯・字幕から 24px。目安は engine.js の ■ 余白）
- 章をまたぐと急に次へ行く: 章の頭の場面に `chapter: { title, bridge }`（前の章の困りごと → この章で足すもの）を書いて扉を出し、voice.mjs をやり直す（engine.js の ■ 章の扉）
- 声の設定（voiceId）はスキルの `voices.json`（`~/.config/tech-explainer/voices.json` で上書き）、鍵は上の「ElevenLabs の鍵」の順に探す。値を表示しない
- 作品（scenes/*.js）はコード（build・voice.mjs・expand.mjs が動かす）。人の作品は中を読んでから流す
