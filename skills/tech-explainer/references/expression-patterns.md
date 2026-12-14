# 表現の型（ai-slide-gen の tech テーマ＝「slidegen-tech」から借りる）

user「表現の手段は slidegen-tech も参考にして下さい。」（2026-12-08）。スライドの型を、**動く**場面に置き換えて使う。

**見た目は tech-explainer の今のテーマのまま**（水色の塗り・厚みのある箱・濃紺の線。user「前のほうがいいです。テーマはそのままで」2026-12-09）。slidegen-tech から借りるのは**表現の幅**（Git のツリー・BPMN・ロジックツリー・ER 図など）で、見た目（方眼・縦線・色）ではない。

**型を足す・直すときは、元の描いた絵と並べて比べる**（文の指示だけで作ると別物になる。2026-12-09 Git のツリーを文から作り、user「元のツリー確認して下さい。techでお願いします。これではgit treeに見えません。」）: 元の絵は、ai-slide-gen（classlab-skills の同じリポジトリのスキル）の tech テーマの見本 `<ai-slide-gen>/themes/tech/examples/pattern-gallery/deck.json`（全 44 枚。絵は ai-slide-gen の `node scripts/deck.mjs build <deck.json>` で描く）の 16 hub・17 flow・18 cycle・19 venn・20 pyramid・21 matrix・22 chart・23 numbers・25 funnel・26 table・27 compare・29 と 30 steps・31 日程表・32 roadmap・37 arch・38 flowchart・39 state・40 gantt・41 tree・42 delta・43 contrast・44 options ほか。swimlane・dfd・overview・gitgraph・erd・hierarchy・journey・screen・capture は、作った人が ai-slide-gen で描いた試しの絵〈公開していない〉が元）。無い型は ai-slide-gen で 1 枚描いてから作る。表し方（線の形・記号・名前の置き方）は元に合わせ、見た目のテーマは今のまま

**型に縛られない**（user「あるものは使えばよいですがかたに縛られないようにしておいて下さい。」）: 合う型があれば使うが、合わないときは箱・線・動きの部品（nodes・edges・motion）で自由に描く。型に合わせるために中身を曲げない。型の一覧の絵は ai-slide-gen の `scripts/dev/make-gallery.mjs tech themes/tech/examples/pattern-gallery/deck.json` で作る `<ai-slide-gen>/themes/tech/gallery/pattern-index.jpg`（Read で見る）、項目は `<ai-slide-gen>/references/layouts.md`、見た目の決まりは `<ai-slide-gen>/themes/tech/guideline.md`。

## 見た目（参考。tech-explainer では使わない。slidegen-tech の決まり）

- 白地にごく薄い方眼、線と字は濃紺 `#0F1E3D`、主役・解決は青 `#2563EB`、強調はシアン `#06B6D4`、障害・警告は赤 `#DC2626`、面は `#F1F5F9`。色は意味だけ
- 見出しの左に青の太い縦線、上に青の等幅の英字ラベル（VECTOR・RERANK・GRAPH など）
- 関数名・コマンド・引数・数値は等幅の字
- 人物は描かない。絵は機器や記号の線画だけ

## 使える図の型（engine/figures/。27 種）

場面に `figures: [{ id, type, area, ...データ }]` と書くと、build が普通の箱・線に置き換える。動きは steps の motion に `{ do: 'reveal', on: <id> }`・`{ do: 'trace', on: <id>, ... }`。名前は `<図の id>.<名前>`（下の「名前」の列）で、`edit`・`omit`・自分の箱と線から指せる。合わないときは型を使わず、箱・線・動きで自由に描く。書き方の約束は `engine/figures/README.md`、見本は `examples/figures/scenes/`（01 tree〜28 venn。02 は部品の見本）。

### 第 1 回の 8 種（見本 01・03〜09。第 2 回で元の tech の表し方〈線の形・記号・名前の置き方〉に合わせた）

| 型 | いつ使う | データの形（主な項目） | 名前 | 既定の動き（reveal ／ trace） | 上限 |
|---|---|---|---|---|---|
| `tree`（ロジックツリー） | なぜそうするか・理由と打ち手 | `root`、`branches: [{ title, sub, note, next }]`（note は理由の箱の右の根拠の字、next は 3 列目の打ち手の箱〈文字か `{ label, sub }`〉）、`heads`（列の見出し。列の数だけ）。next が 1 つも無ければ 2 列で、理由の箱が右の端まで伸びる | `root`・`1`〜・`n.note`（根拠の字）・`n.next`・`head.root`・`head.branch`・`head.next`／線 `root-n`・`n-next` | 結論（濃紺の塗り）→ 最初と最後の枝の線が同時に伸び（幹が上下へ）→ 間の枝 → 理由を上から（根拠の字は箱と一緒。only に `n.note` で後から）→ 打ち手 ／ 根から葉へ札（`to` で 1 本の枝）。結論は波紋だけ、打ち手のある理由は ✓、打ち手の無い理由と打ち手は active | 枝 6 |
| `gitgraph`（Git のツリー） | ブランチ・マージ・リリースの流れ | `branches: ['main', { name: 'fix/login', tone: 'accent' }]`（分かれる段は元の段より後ろ。tone を書かなければ上から muted・accent・warn・ink で、書いた色とは重ならない）、`events: [{ type: 'commit'\|'branch'\|'merge'\|'tag', branch, from, label, sub, note }]`（merge は上下どちらの段へも。from の先頭がもう branch の祖先なら止める） | 段の名前・`n`（n 番目の出来事の点か旗）・`n.msg`（点の下の字）・`n.note`（上の帯の補足の札）／線 `a-b`・`n-t`（旗の柄）・`n.note-n`（補足の点線） | 段は色の違う太い管、コミットは段の色の点、合わさった点は白抜きの輪（ring）、分かれる・合わさる線は半列で斜め（直角に折らない。分かれる線の横の部分は元の段の色）、段の名前は左の等幅 40px、旗は ink の塗り。根の段の名前 → 出来事の順に線が伸びて点（merge は波紋、tag は柄が伸びて旗、note は札と点線）／ 時間の順に点が光り、札が線を進む（`to` でその点の祖先だけ・`branch` でその段だけ・`text`・`icon`） | 段 4・出来事 12 |
| `erd`（ER 図） | テーブルと関係・データの形 | `entities: [{ name, columns: ['列', { name, key: 'PK'\|'FK' }], pos: 'r1c2', change: 'new'\|'changed' }]`、`relations: [{ from, to, card: '1:N', label }]`（どの 2 つの表もつなげる: 隣は真っすぐ・違う段の違う列は Z・同じ段の飛び越しはコの字〈段のあいだを通る〉） | `<表>`・`<表>.1`〜（行）／線 `<from>-<to>`（`<線>.from`・`<線>.to` は無い） | 表は kind 'table'（薄い水色の帯に左寄せの名前・等幅の列・行の区切り。PK・FK の無い行は見えない札で高さをそろえる）、数は線の端の記号（1＝短い縦線・多＝カラスの足）、change は太い輪郭＋右上の札「追加」「変更」、label は線の横の字。表と行 → 線が 1 の側から伸びる（1 の縦線は伸び始め、カラスの足は伸びきる直前）→ 関係の名前 → N の側に波紋（`part: 'tables'\|'relations'`）／ 関係の線をたどる（from の既定は親の表＝1 の側しか持たない表。札は流さない） | 表 6（3 列×2 段）・列 6・関係 7 |
| `hierarchy`（階層図） | 機能・ディレクトリ・概念の木 | `root`、`children: ['字', { label, sub, children }]`、`direction: 'down'\|'right'` | `root`・`1`・`1.2`（道の番号）／線 `<親>-<子>` | 段ごとの塗り（根は濃紺・1 段目は薄い水色・2 段目から下は白で字は 600）。down の根は 1 段目より広い。段ごとに線が伸びて子が出る ／ 根から段ごとに札（`to` でその箱まで）。根は波紋だけ、途中は ✓、行き先は active | 深さ 3・子 6・箱 16・葉 8（right は 6） |
| `arch`（構成図） | 全体の部品とつながり | `columns: [{ label, nodes: ['字', { id, label, sub, icon, store, shape, stack, note, mono }] }]`、`edges: [{ from, to, label, arrow, dotted }]`（逆向きの 2 本〈行きと帰り〉も書ける）、`store: { id, label, sub, place: 'base'\|'column', shape, mono }`、`storeShape: 'cylinder'\|'open'` | 箱の `id`（無ければ `<列>.<行>`）・`<id>.note`・`head.<列>`・`store`／線 `<from>-<to>` | 線は横と縦だけ（高さのそろわない隣の列へは直角の折れ線）、札は線の横の字、store は図の下の横長の円柱へ真下に線を下ろす（`storeShape`・`shape` で左右が開いた長方形にもできる。下の「保管所の形」）、stack は束（×台数）、列の見出しは控えめ。左の列から、入る線が伸びて箱が出る → 最後に円柱 ／ `path: ['browser', 'api', 'db']` の順に札が流れる | 列 2〜4・1 列の箱 4・線 12 |
| `swimlane`（スイムレーン／BPMN） | 誰が何をするか・受け渡し | `lanes: ['エンジニア', { label, pool }]`、`dataLane: 'データ'`（いちばん下の薄い灰の帯）、`changeTag`、`nodes: [{ id, label, lane, col, type: 'start'\|'end'\|'decision'\|'parallel'\|'store'\|'data', changed, shape }]`、`edges: [{ from, to, label, route }]`、`storeShape: 'cylinder'\|'open'` | `pool.n`・`band.n`（データの帯）・`lane.n`・`<id>`・`<id>.name`／線 `<from>-<to>`・`div.n` | 枠と区切りは細い灰、札は線の横の字、`changed: true` で「変わる」の札。別のレーンへは横に出て上から入る線を先に使う。プール → レーン（帯は最後のレーンと一緒）→ 列の順に箱 → 変わる箱に波紋 ／ 開始から印が進み、ゲートウェイで分かれる（`choose`・`from`・`to`）。線は BPMN 2.0 の決まりで自動: 順番の流れは実線、別のプールとのやり取り（メッセージフロー）と、データの保管所（store は既定で円柱〈`storeShape`・`shape` で左右が開いた長方形〉、data は左右が開いた長方形〈元の試し 01〉）との線（データの関連付け）は点線。As-Is・To-Be は step の `status: { text: 'As-Is', tone: 'dark' }`・`{ text: 'To-Be', tone: 'lime' }` で出し、changed の札と組み合わせる | レーン 4・箱 12・線 14・列 8 |
| `flowchart`（フローチャート） | 処理の順・分岐・やり直し | `nodes: [{ label, sub, note, type: 'start'\|'end'\|'decision', yes }]`（sub は箱の中の 2 行目、note は箱の外の灰の等幅の注記）、`loops: [{ from, to, label, side }]`、`exit: [{ from, label, box, type }]`（開始は先頭・終わりは最後だけ。分かれるのは判断だけで、判断からは 2 本以上） | `1`〜`n`・`n.exit`・`n.note`／線 `i-(i+1)`・`n-exit`・`<from>-<to>` | 札は線の横の字（yes は右・戻りは外側・出口は上）、処理・開始・終わりの箱は幅がそろう（1 本の背骨）。上から順に線と箱（注記は箱の 0.15 秒あと。出口・戻りはその箱のすぐあと）／ 上から印が進み、判断で波紋（`choose` で戻る）。強調は `set`、補足は右に自分の card | 箱 6（7 個以上は 2 つの図に分ける）・戻り 3・出口 2 |
| `state`（状態遷移図） | 状態の変わり方・止まる所 | `states: [{ name, sub, stop: true, pos: 'bottom' }]`、`transitions: [{ from, to, label, dotted }]`、`start`（`'名前'` か `{ to, label }`） | `<name>`・`start`・`start.label`／線 `<from>-<to>` | 往復は上下の弧、先へ飛ぶ線は上の弧・戻る線は下の弧、右隣はまっすぐ、下の段から上の段の別の列へは斜めの線。札は線の横の字、stop は最初から warn の輪郭、角は 24px。開始の黒丸（UML。平ら）と札 → 状態が左から（帰りの弧・戻る線・斜めの線は最後）／ `from` から `to` へいちばん短い道を札が進む（stop は通っても着いても problem。縦・斜めの線を通るときは札はアイコンだけ） | 状態 6・線 10 |

- trace（たどる）の見た目はどの型も同じ: **通った線は光って（active）そのまま残る**（札〈印〉と一緒に伸びる。線の上の丸札〈labelPos: 'on'〉の所では消えて札の先からまた出る。線の横の字の札〈labelPos〉の所では消さずに通しで進む）、通った箱は ✓（done）、着いた箱は光る（active）。次のステップで光りを戻すときは、線と箱を `set` で `plain` にする
- 上限を超える・area に入らない・必須が無い・線の札どうしが重なる／線が札を横切る・trace の札の字が線に収まらないときは、build が「場面のファイル: 図 <id>（<型>）: …」のエラーで止める（はみ出したまま描かない）
- 型が描かない線（arch の離れた列・state の下の段の横など）は、場面の `edges` に `via` を書いて自分で足す。自分で足す線の札も、型の線と同じ線の横の字（`labelPos: 'above'` など。横の線は上・縦の線は右）にそろえる（見本 04・05）
- **保管所の形は資料に合わせて選ぶ**（2026-12-09 user「可変にして資料によるやろ」）: swimlane・dfd・arch は、図ごとに `storeShape: 'cylinder' | 'open'`、箱ごとに `shape: 'cylinder' | 'open'`（箱が図に勝つ）で、円柱（BPMN のデータの保管所・データベース）か、左右が開いた横長の長方形（元の tech・DFD の形。slidegen の openRect「円柱にしない」）を選ぶ。既定は今の形（swimlane の store と arch は円柱、swimlane の data と dfd は開いた長方形）。見本 07 は元の tech の絵に合わせて `storeShape: 'open'`。開いた長方形は厚みを付けず、白のときは塗らない（線だけ）。dfd の円柱は仕切りが無いので id を名前の前に 1 行で書き、arch の開いた長方形はふたと底が無いので列の箱と同じ高さ
- 線の横の札（labelPos）は 24px の太字（スキルの決まり「字は 24px 以上」。2026-12-09 に 21px から上げた）。型が並べる基準の大きさは元の tech（字 40px 超・箱が枠いっぱい）より小さいが、図の `size`（既定 `'auto'`）で、型が並べた結果を area に入る倍率まで一律に大きくする（中身が少ない図は元のように大きく、多い図は基準のまま。`'fixed'` で基準のまま、数で倍率。上限と仕組みは `engine/figsize.js`）
- 第 2・3 回の型も、色はテーマの役の色（元の青は水色か濃紺、赤は橙）。元との違いは下の比較の絵で見る

### 第 2・3 回の 19 種（見本 10〜28）

元の絵の場所: 「gallery NN」は `<ai-slide-gen>/themes/tech/examples/pattern-gallery/deck.json` の NN 枚目（ai-slide-gen で build すると `build/slides/NN.png`）。「試し NN」は作った人が ai-slide-gen で描いた試しの絵（公開していない）。

| 型 | いつ使う | データの形（主な項目） | 名前 | 既定の動き（reveal ／ trace） | 上限 | 元の絵 |
|---|---|---|---|---|---|---|
| `table`（比較表） | 手段を観点で比べる | `columns: ['メール', 'チャンネル']`、`rows: [{ label, cells: ['✕', '○'] }]`（○ △ ✕ は大きな記号）、`highlight`（列名か 0 始まりの番号。帯で囲む） | `head.1`〜（列の見出し）・`1`〜（行の名前）・`r.c`（セル）・`band`／線なし | 見出しと帯 → 行ごとに名前 → セルが左から ／ `col` か `row` でその列・行のセルを順に光らせる（active） | 列 5・行 6 | gallery 26 |
| `delta`（いま → 変えた後。compare も） | 何をどう変えるか | `rows: [{ label, before, after, change: true \| false \| 'warn' }]`、`beforeLabel`・`afterLabel`・`changeTag`。compare（Before / After）は全部の行で label を省き、`beforeLabel: 'これまで'`・`afterLabel: '導入後'` | `head.before`・`head.after`・`k`（行の枠）・`k.label`・`k.before`・`k.after`／線 `k.before-after` | 見出し → 行（枠・名前・いま）→ 矢印が伸びて変えた後（変える行は active）／ `to` の行を いま（done）→ 札 → 変えた後（active。warn は problem）。省くと変える行を全部 | 行 5 | gallery 42（delta）・27（compare） |
| `options`（案の比較） | 2〜3 の案から選ぶ | `options: [{ title, pick, nodes: [{ label, tone: 'sol' \| 'hi', shape: 'store', edge, note }], side: { of, label, shape, edge }, verdict, good }]` | `k`（案の枠）・`k.title`・`k.j`・`k.j.note`・`k.side`・`k.verdict`／線 `k.j-(j+1)`・`k.<of>-side` | 枠と題 → 構成図（線が伸びて箱）→ 評価 → おすすめの枠が active と波紋 ／ `card` の案を上から下へ（札は流さない。通った線は光る） | 案 2〜3・箱 4 | gallery 44 |
| `contrast`（2 つの流れ） | 同じきっかけからの違い | `left`・`right: { label, steps: ['字', { label, sub, style: 'plain' \| 'dashed' \| 'warn' \| 'sol' }], note }` | `left`・`right`（面）・`left.tag`・`left.1`〜・`left.note`／線 `left.1-2`…・`left-right` | 面と札 → 左右を同時に 1 段ずつ → 面のあいだの矢印 → 下の字 ／ 左右を同時に 1 段ずつ（札なし）、最後に warn の段は problem・ほかは active と波紋（`side` で片側） | 段 2〜4（元は 5。高さに入らない） | gallery 43 |
| `hub`（ハブ） | バラバラの入口を 1 つにまとめる | `inputs`・`outputs: ['字', { label, sub, icon }]`、`center: '字' \| { title, sub }`、`inputsLabel`・`outputsLabel` | `center`・`in.1`〜・`out.1`〜・`head.in`・`head.out`／線 `in.n-center`・`center-out.n` | 入口 → 線が集まって丸 → 線が広がって出口 ／ 入口から丸へ札が集まり、丸に波紋、出口へ広がる（`from`・`to` で 1 本。`text`・`icon`） | 入口・出口 各 5 | gallery 16 |
| `flow`（処理の流れ・steps） | 工程の順・どこが自動か | `steps: ['push', { label, sub, icon }]`、`highlight: { from, to, label }`、`caption`。STEP の札は `tags: true \| ['聞く', …]`・`lastLabel`・`dir: 'down'` | `1`〜・`n.title`・`n.sub`（札のとき）・`hl.label`・`caption`／線 `1-2`…・`hl`（角かっこ） | 箱が順に出て矢印 → 角かっこと字 → 下の字 ／ 札が左から右へ（通った箱は done、着いた箱は active。`from`・`to`。ease out） | 工程 2〜6 | gallery 17（flow）・29・30（steps） |
| `cycle`（循環図） | 繰り返す段階・ループ | `steps: ['読む', { label, sub, icon }]`、`center` | `1`〜（1 がいちばん上）・`center`／線 `1-2`…`n-1`（弧） | 真ん中の字 → 1 → 弧が伸びて次の箱（時計回り）→ 最後の弧 ／ `from`（既定 1）から時計回りに札、`to` で止める（省くと 1 周。`text`・`icon`） | 段階 3〜6 | gallery 18 |
| `dfd`（データフロー図） | データがどこからどこへ流れるか | `level: 0 \| 1`、`processes: [{ id, label }]`、`externals: ['資料']`、`stores: [{ id, label, shape }]`（level 1）、`flows: [{ from, to, label }]`、`storeShape: 'open'\|'cylinder'` | `p.<id>`（処理の丸）・`x.<番号>`（外）・`s.<id>`（保管所）／線 `<from>-<to>`（同じ向きの 2 本目は `.2`） | 処理は水色の丸（上に id）、外は角の無い四角、保管所は既定で左右が開いた長方形（上下 2 本の線と左の仕切り。仕切りの左に id、右に名前。元は円柱にしない。`storeShape: 'cylinder'` で円柱にもできる〈id は名前の前に「D1 索引」〉）。外 → 処理 → 保管所 → 流れが 1 本ずつ ／ `from` から `to` へ流れの向きに（`text`・`icon`） | level 0 は処理 1・level 1 は処理 2〜6、外 4、保管所 4、流れ 12 | 試し 02（level 0。level 1 と保管所の形は slidegen の `visual-flow.mjs` の dfd の指示） |
| `overview`（全体像） | 全体の中の今の位置・章の地図 | `groups: [{ label, steps: ['取得', { label, who, note }] }]` | `1`〜（通し番号）・`n.who`・`g1`〜（帯）・`g1.label`・`g1.more`／線 `1-2`… | 帯と名前 → 箱が左から順に出て矢印 ／ `from`〜`to` を done、`to` が active（札は流さない） | グループ 5・箱 4〜20（11 個以上は 2 段） | 試し 03 |
| `sequence`（シーケンス図） | 呼び出しと戻りの順 | `participants: ['Claude Code', { label, icon }]`、`messages: [{ from, to, label, reply: true }]`（from・to は名前か 1 始まりの番号） | `1`〜（参加者）・`n.a1`…（活性の箱）・`n.end`／線 `m1`…（メッセージ）・`n.l1`…（ライフライン） | 参加者 → ライフラインが伸びて活性の箱 → メッセージが上から ／ 札が上から順に渡る（`to`・`from`・`text`・`icon`） | 参加者 2〜5・メッセージ 6 | 元の絵なし（UML の決まり） |
| `gantt`（時間軸・日程表） | 何がいつ起きたか・いつ何をするか | `ticks: ['0時', '3時', …]` か `periods: ['1 か月目', …]`、`rows: [{ label, bars: [{ from, to, fill, dotted, end: 'x', text, inside }] }]` | `N`（行の名前）・`N.M`（帯 span）・`N.M.x`・`N.M.text`／`axis`・`tick.K`／`period.K`・`div.K`・`sep.K`・`col` | 軸と目盛り（か見出しと区切り）→ 帯が時刻の順に伸び、✕ と字（`part: 'frame' \| 'rows'`・`rows: [番号]`）／ trace なし | ticks 2〜10・periods 2〜6・行 6・帯 1 行 3 | gallery 40（gantt）・31（日程表） |
| `timeline`（年表・ロードマップ） | 段階の移り変わり・今どこか | `events: [{ date, title, note }]`、`current`（1 始まり）、`variant: 'roadmap'`（省くと年表） | 年表 `axis`・`N.dot`・`N.date`・`N`／roadmap `N`・`N.note`・`now`／線 `N-(N+1)` | 年表は軸 → 点・日付・箱、roadmap は丸と札 → 矢印 → 次の丸 → 現在地（`part: 'frame' \| 'current'`・`events: [番号]`）／ trace なし | 出来事 2〜6 | gallery 32（roadmap。年表は元の絵なし） |
| `chart`（棒グラフ） | 数の大きさを比べる | `bars: [{ label, value, highlight }]`、`title`、`unit`、`kpi: { title, value, unit, note }` | `card`・`title`・`1`〜（棒）・`n.value`・`n.label`・`base.l`・`base.r`・`kpi`・`kpi.value` …／線 `base` | カードと題 → 基準線 → 棒が左から出て値が 0 から数える → 強調の棒に波紋 → 要点のカード ／ trace なし | 棒 2〜6 | gallery 22 |
| `numbers`（数字のカード） | 決まりの数・要点の数 | `kpis: [{ title, value, unit, note }]`（value が数なら 0 から数える） | `1`〜（カード）・`n.title`・`n.value`・`n.unit`・`n.note` | カードが左から、項目名 → 数 → 補足 ／ trace なし（強調は ripple と dim） | カード 2〜4 | gallery 23（24 の hero は無い） |
| `funnel`（絞り込み） | 段ごとに数が減る | `stages: [{ label, value }]`、`unit` | `1`〜（段。上から）／線なし | 下が狭い台形を積み、上ほど淡く下ほど濃い水色の系統（accentTint → accent → accentDeep → ink。灰を挟まない）。上の段から 1 つずつ ／ 上から波紋が下り、通った段は done、着いた段は active（`to`） | 段 2〜5 | gallery 25 |
| `pyramid`（ピラミッド） | 層の多い少ない・役割の積み方 | `levels: [{ label, desc }]`（上から） | `1`〜（段）・`n.desc`／線 `n-desc`（点線） | 上が狭い台形を積み、上ほど濃い水色の系統（ink → accentDeep → accent → accentTint。灰を挟まない）。下の段から積み上がる → 点線と説明 ／ 下の段から登る（`to`） | 段 2〜5 | gallery 20 |
| `matrix`（2×2） | 2 つの軸で位置づける | `xAxis`・`yAxis: { low, high }`、`items: [{ label, quadrant: 'tl' \| 'tr' \| 'bl' \| 'br', highlight }]`、`quadrants: { tr: '目指す所' }` | `q.tl`〜`q.br`・`axis.l`・`axis.r`・`axis.t`・`axis.b`・`x.low`・`x.high`・`y.low`・`y.high`・`1`〜・`n.dot` | 区画 → 軸が伸びる → 軸の名前 → 項目（highlight は波紋）／ 項目に波紋で今ここ（`to`。省くと highlight） | 項目 8・1 区画 3 | gallery 21 |
| `screen`（画面の略図） | 画面のどこで何をするか | `areas: [{ label, pos: 'header' \| 'left' \| 'main' \| 'right' \| 'footer' \| 'x,y,w,h', kind }]`、`callouts: [{ n, text, area }]` | `window`・`dot.1`〜`3`・`url`・`area.N`・`area.N.k`・`n`（説明）・`n.num`（番号の丸） | 枠 → 丸と URL → 区画 → 説明が番号の順に ／ 区画に波紋、番号の丸が今ここ（`to`。省くと全部） | 区画 2〜8・説明 6 | 試し 08 |
| `venn`（ベン図） | 3 つが重なる所 | `circles: ['意味の近さ', '言葉の一致', 'つながり']`、`center` | `N`（円）・`N.name`・`center` | 円が 1 つずつ → 真ん中の丸と波紋（`circles: [番号]`・`part: 'circles' \| 'center'`）／ trace なし | 円 2〜3 | gallery 19 |

## 型と、動画での動かし方

型になったもの（上の 2 つの表）は、決まった動き（reveal・trace）がこの動かし方になっている。型が合わないときに箱・線・動きで描く目安:

| スライドの型 | いつ使う | 動画での動かし方 |
|---|---|---|
| table（比較表） | 複数の手段を観点で比べる | 行（手段）を順に pop → 観点の列を 1 つずつ光らせ、声でその列を比べる → 勝ち・負けのセルに印 |
| options（案の比較） | 2〜3 の案から選ぶ | 案のカードを順に出し、小さな構成図を grow → おすすめの案に枠と ripple |
| delta（いま → 変えた後） | 何をどう変えるか | 行ごとに「いま」を出し、矢印が伸びて「変えた後」へ（変える行だけ強調、変えない行は灰色） |
| tree（理由のツリー） | なぜそうするか | 結論を出し、枝が 1 本ずつ伸びて理由と根拠が出る |
| contrast（2 つの流れ） | 同じきっかけからの違い | 左右の流れを同時に 1 段ずつ進め、分かれ目で片方を警告の色に |
| arch（構成図） | 全体の部品と線 | 箱を左の列から pop、線を grow、データは packet で流す |
| flowchart | 処理の順・分岐・ループ | 今の箱に印が進み、分岐で判定、ループは戻る矢印を grow |
| state（状態遷移） | 状態の変わり方 | 今の状態が光り、遷移の矢印を grow して次の状態へ |
| gantt（時間軸） | 何がいつ起きたか | 時間軸の目盛りに沿って棒が伸びる |
| overview（資料の地図） | 全体の中の今の位置・章の扉 | 章の帯を並べ、今の章を光らせる（章の扉に使う） |
| swimlane・dfd | 誰が何をするか・データの流れ | レーンごとに順に動き、データは packet で渡す |
| hierarchy | 機能・概念のツリー | 根から枝を順に grow |
| numbers・chart | 数の大きさ | 数を count（chart の棒は pop で出て、値が 0 から数える。縦に伸ばす部品は無い） |

## 複数の手段を比べる作品の締め（必須）

1. **比較表**（table を動かす）: 行＝手段、列＝何を足すか・得意な質問・苦手なこと・速さ・費用・準備の重さ・自分たちのシステムでの今
2. **まとめ**（overview の分かれ道か options）: 「どんな質問ならどれを使うか」の選び方と、覚えてほしい要点 3 つ
3. 比較表とまとめは静止画でも書き出して、資料として渡す（`check.mjs` の静止画か、ai-slide-gen の tech で 1〜2 枚のスライドにする）
