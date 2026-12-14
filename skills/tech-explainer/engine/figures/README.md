# 図の型（engine/figures/）— 型を足す人の約束

型は「箱と線の下書きを作る道具」。並べた結果は今と同じ普通の nodes・edges・motion になり、今の検査（はみ出し・余白・重なり・線の横切り・動きの途中）がそのまま効く。仕組みは `engine/figures.js`、手本は `tree.js`（ロジックツリー）。

## 足し方（型 1 つ = ファイル 1 つ）

1. **テストを先に書く**: `tests/figures/<型>.test.mjs`（手本は `tests/figures/tree.test.mjs`）。落ちるのを確かめてから作る
2. **型のファイルを置く**: `engine/figures/<型>.js`。**登録の 1 行は要らない**（build・engine・expand・テストが `engine/figures/<型>.js` をファイル名の順に読む。`scripts/lib/engine-files.mjs`）。ファイル名は型の名前と同じ（英小文字・数字・-）にし、その型を 1 つだけ登録する（違えば「engine/figures/<ファイル>: …」で止まる）。ほかの名前（`.` で始まる・空白や大文字を含む。Finder の複製「tree copy.js」など）は読まない。構文の誤りは「engine/figures/<ファイル>:<行>: …」で止まる（build は exit 2）
3. **見本の場面**: `examples/figures/scenes/NN-<型>.js`（1 型 1 場面・4〜6 ステップ・20〜30 秒・声なし。番号は下の表。`explainer.json` は触らない〈total 28 で用意してある〉）
4. **確かめる**: `node --test <skill>/tests/` → `node scripts/build.mjs examples/figures --scene NN --out /tmp/x.html`（エラー 0。注意も読む）→ `check.mjs`（DOM の問題 0）→ `same-frame.mjs` → `render.mjs` で途中のコマを見る

共有のファイル（`figures.js`・`engine.js`・`states.js`・`door.js`・`edges.js`・`nodes.js`・`lib.js`・`inspect.js`・`build.mjs`・`tests/helpers/`）は書き換えない。部品が足りないときは、型のファイルの中で今の部品を組み合わせるか、担当のメインに相談する。

見本の番号（01〜09 は第 1 回、10〜28 は第 2・3 回。型ごとのデータの形・既定の動き・上限・元の絵は `references/expression-patterns.md` の表）。新しい型は 29 から（`explainer.json` の total も一緒に上げる）:

| 番号 | 型 | | 番号 | 型 | | 番号 | 型 |
|---|---|---|---|---|---|---|---|
| 01 | tree | | 11 | delta | | 21 | timeline |
| 02 | 部品の見本 | | 12 | options | | 22 | chart |
| 03 | gitgraph | | 13 | contrast | | 23 | numbers |
| 04 | erd | | 14 | hub | | 24 | funnel |
| 05 | hierarchy | | 15 | flow | | 25 | pyramid |
| 06 | arch | | 16 | cycle | | 26 | matrix |
| 07 | swimlane | | 17 | dfd | | 27 | screen |
| 08 | flowchart | | 18 | overview | | 28 | venn |
| 09 | state | | 19 | sequence | | | |
| 10 | table | | 20 | gantt | | | |

## 場面での書き方

```js
SCENES.push({
  no: 1, title: '…',
  figures: [{
    id: 't', type: 'tree', area: [100, 270, 1330, 600],   // 置き場所 [x, y, 幅, 高さ]。省くと [100, 270, 1720, 600]
    size: 'auto',                                          // 大きさ（省くと auto。下の「図の大きさ」）
    root: '答えが外れる', branches: [{ title: '…', note: '正解は 8 位', next: 'RAG' }], // note は理由の箱の右の字、next は 3 列目の箱
    edit: { 't.2': { sub: '直した字', dy: 10 } },          // 型の箱・線・行を 1 つだけ直す（箱は dx・dy で場所をずらす）
    omit: ['t.4.next'],                                    // 消す（消した箱につながる線も消える）
  }],
  nodes: [{ id: 'mine', kind: 'box', x: 1510, y: 754, w: 310, h: 108, label: '自分の箱' }],
  edges: [{ id: 'toMine', from: 't.4.next', to: 'mine' }],                // 型の名前を指してつなぐ
  steps: [
    { caption: '…', motion: [{ do: 'reveal', on: 't', at: 0.3, only: ['t.root', 't.1'] }] }, // only: 書いた箱と、その箱へ入る線だけ（下の「only」）
    { caption: '…', motion: [{ do: 'trace', on: 't', to: 't.2' }], set: { 't.root': 'active' } }, // 自分の set・delay が勝つ
  ],
});
```

- 名前は `<図の id>.<名前>`。set・badges・motion・label・delay・edges の from/to で、今の部品と同じに指せる
- 型の箱と線の最初の状態は `plain`（✓ の無い普通の見た目）。reveal で伸ばす線は最初は出さず、plain のまま伸びる
- only: 書いた名前（箱・線）と、書いた箱へ入る線を出す。ただし線のもう一方の箱が、その reveal が出す箱で、前のステップでも今も出していないなら、その線は出さない（出ていない箱から線が伸びない）。出ている箱へ入る線を後から出すときは、線の名前を書く（06-arch の `a.usage-db`）
- reveal は、前のステップまでの reveal で出した箱を pop し直さず、伸ばした線を伸ばし直さない（一部を only で出したあとに、only なしで残りを出せる。出し直すと不透明度が 1 から 0.09 に落ちてちらつく）
- trace（たどる）の見た目は全部の型で同じ（下の「trace の約束」）。通った線は光ったまま残るので、次のステップで戻すときは `set` で `plain` にする
- build は、どの型でも、線の札どうしが 8px より近い・線がほかの線の札を横切ると、名前と札の字を含むエラーで止める（check の「札が重なる」「線が札を横切る」を先に。`figures.js` の labelClashes）。比べるのは**同じ時に見える線**だけ（最初の姿と、各ステップの終わりの姿。check が撮る姿）。同じ場所の札をステップで入れ替えて 1 本ずつ出す（片方を `edit` の `hidden: true` で隠し、`set` の `hide`・`show` で入れ替える）のは止めない
- edit の dx・dy で箱を動かしても、線の `via`（折れ点。絶対座標）は動かない。折れ線の箱を動かすときは、線も `edit: { 't.root-1': { via: [[x, y], …] } }` で直す。箱の行（lines）は行の名前で直す（`lines` ごとは直せない）
- edit の間違いは、図の id と名前を含むエラーで止める: `dx`・`dy` は数（px。文字は数に直さない）、`via` は `[[x, y], …]`、線の `from`・`to` は変えられない（型の線のつなぎ先は型が決める。自分の箱へは自分の `edges` でつなぐ）
- trace は、型が omit の前の形で道を決める。道の途中の線・箱を omit で消してあると、その先の箱まで札なしで光ってしまうので「trace の道の … は omit で消してある」で止める（omit から外すか、消した所を通らない to・from を選ぶ）。道の終わりの箱を消しただけなら、手前までたどる
- trace の札の見張り（`ctx.fitPacket` と arch・state の線の長さ）は、edit・omit のあとの場所で見る。札の字が線に収まらないときは、edit の dx で箱を離せば通る（寄せれば止まる）。omit で消した線は見ない
- 型から抜ける: `node scripts/expand.mjs <作品>/scenes/NN-x.js` → `<作品>/expanded/NN-x.js`（普通の nodes・edges・motion。scenes/ の元と置き換えて自由に直す。書き出す先が既にあるとき・元の場面と同じときは止まる。上書きは `--force`）。並べ方はテーマの厚みで変わるので、作品のテーマで書き出し、ファイルの頭にテーマと厚みを書く（ほかのテーマで build するなら `--theme <名前>` で書き出し直す）。build の「最初のステップに set がある」の注意は、最初の状態（`state`）を書いた箱・線には出さないので、書き出した場面も元と同じ注意になる。大きくした図は、大きくしたあとの座標と字の大きさ（`size`・`labelSize` など）で書き出す

## 図の大きさ（size）

型は**基準の大きさ**（型の SIZE の字・ctx.need の箱）で並べ、仕組み（`engine/figures.js` と `engine/figsize.js`）が図ごとに一律に大きくする。中身が少ない図は元の tech のように箱も字も大きく area いっぱいに、中身が多い図は今の大きさのまま（倍率は 1 より小さくしない。図全体は縮めない）。

| size | 中身 |
|---|---|
| `'auto'`（既定・省いたとき） | area に入る最大の倍率 k で大きくする。上限は 1.6 倍（`EP.figsize.LIMIT.max`）で、いちばん大きい字が 56px（`LIMIT.font`。見出しの 64px より小さく）を超えない倍率まで。字の大きな数の図（numbers・chart の 120px〜）は大きくしない |
| `'fixed'` | 型の並べたまま（今までと同じ） |
| 数（1 以上。例 `1.2`） | その倍率。入らなければ止まった見張りを添えて止める（「size 1.8 では置き場所に入らない（外形が置き場所からはみ出す）。入るのは約 1.34 倍まで（size を小さくするか、area を広げる）」・「size 1.5 では箱 mine に近づく（10px。24px 以上空ける）。入るのは約 1.23 倍まで（…）」） |

決め方（auto）: area を 1/k に縮めた置き場所で型の layout を呼び直し、それを area の左上から k 倍にする（型は置き場所に合わせて箱を広げたりあいだを空けたりするので、並べた結果の外形だけを見ると、ほとんどの図が area いっぱいで大きくできない）。次のどれかで止まる k は使わない（0.01 刻みで、上限から二分で探す）:

- 型が縮めた置き場所で「入らない」と止める・外形（箱と厚み・線の折れ点・線の札・枠の札の出っ張り）が縮めた置き場所からはみ出す
- その図の reveal・trace と線の札の見張りが止める（trace の札が線に収まらない・札が近い。線の端のすき間 10px と矢印は大きくしないので、倍率ごとに見直す）
- 場面に自分で書いた箱（nodes）と、同じ場面のほかの図の箱に、箱と箱の 24px（か基準のすき間の狭いほう）より近づく（area の中の空いた所に自分の箱を置いた場面・図を 2 つ並べた場面）。
  図が 2 つ以上あるときは、先に書いた図から順に倍率を決め、ほかの図は決めた大きさ（まだの図と大きくしない図は基準の大きさ）で見る（大きくした図どうしが重ならない）
- **形を崩す**（auto だけ。倍率の数は書いた倍率のまま）: 縮めた置き場所で並べ直すと、型が area に合わせて広げていた箱・段差・幅のそろいが変わる。次のどちらかが下がる k は使わない
  - 字の入る広さ: 字のある箱の「箱の大きさ ÷ 字に要る大きさ」（`ND.contentNeed`。build の「箱が小さいかもしれない」と同じ見積もりで ✓ の分は除く。幅と高さの小さいほう）を、基準か `LIMIT.room`（1.3）の小さいほうより下げない（丸めの分 1% は許す）。英数字は見積もりより 3 割ほど広いことがあるので、基準で余裕のある箱も 1.3 倍までしか狭くしない（見本 26 の強調の丸が 203px から 196px になり、字が 26px から 27px になって check の「余白が足りない」が出た）
  - 型の keep: register の `keep(parts)` が返す `{ 名前: 比 }`（型が area に合わせて決めた形）を、基準より下げない（0.01 まで許す）。今の型: timeline のロードマップの段差 `rise`（上がり幅 ÷ 直径。見本 21 で 1 段 53px が 13px になり、ほぼ平らになった）・erd の表の幅のそろい `even`（いちばん狭い表 ÷ 広い表。468px ×3 が 321・515・321px になった）・matrix の強調の丸 `hl`（直径 ÷ 字の大きさ）
  - このため、型が area に合わせて広げていた箱は、ここまでは少し狭くなることがある（tree の枝の箱の高さなど）。中身が中くらいの型（swimlane・arch・state・dfd・sequence・options・hub）は、あいだの下限で area がほぼいっぱいなので、auto でもほとんど大きくならない

大きくするもの・しないもの:

- 大きくする（倍率 k）: 位置・箱の w・h・字（`size`〈書いていなければ 30。帯 span は 26〉・`subSize`・`lineSize`〈既定 24〉・アイコン `iconSize`〈書いていなければ基準の箱の既定の大きさ〉・右の字 `aside.size`・枠の札 `tagSize`〈既定 24〉・線の札 `labelSize`〈横の札 24・丸札 21〉）、表（kind table）の中の余白 `padScale`（帯の上下・行の上下と左右・行のあいだ・区切りの線。字だけ大きくすると行の高さの合計が箱に足りず、表の下に 1 行分ほどの空きができた。余白は整数の px に切り捨て）、角の丸み `radius`・`tagDx`、矢印（kind arrow）の端の点、線の `via`・`fromShift`・`toShift`・`curve`。trace の札（packet）の字も `size`（24×k）で大きくなる。字は小数を切り捨て、座標と箱の大きさは整数の px（端数のある箱は pop の途中のコマが撮るたびに変わった）
- 大きくしない: 線の太さ・矢印・厚み（depth）・束（`stack`）の後ろの 2 枚のずれ（28px。手前の箱を k 倍にしてずれを足す。箱の w・h ごと大きくすると手前の箱が余分に大きくなり、面の真ん中が隣の箱とずれた）・余白の決まり（MARGIN・表のほかの箱の中の余白）・`fromGap`・`toGap`。時刻（reveal・trace の at・dur・拍のあいだ）も変えない
- edit・omit は大きくしたあとの形に当たる（edit の `dx`・`dy`・`via` は大きくしたあとの px、edit の `size` はそのまま）。自分の線の `via`（絶対座標）は動かないので、図の箱につなぐ自分の線に `via` を書いた場面は `size: 'fixed'` にするか via を直す
- 型の reveal・trace に渡す `parts` と `ctx` は、縮めた置き場所で並べた**基準の大きさ**の形（型が自分の定数で場所を見分けても合う。overview の「箱の左の端が帯の左の端から 16px」）。`ctx.final` も基準の大きさに戻した形。本当の札の見張り（`ctx.fitPacket`）は大きくした形と大きくした札で見る
- 字の大きさの部品（`labelSize`・packet の `size`・`tagSize`・`aside.size`・表の `padScale`）は書いたときだけ効く（書かない線・札・箱は CSS のまま。figures を使わない作品〈RAG の動画〉は変わらない）
- テスト: 型のテストの `expandOne` は size を書かない図を `'fixed'` で置き換える（並べ方を基準の大きさで見る）。大きくする仕組みは `tests/engine/fig-size.test.mjs`、全部の見本で決まりを保つことは `tests/engine/fig-size-examples.test.mjs`（tech・dark・podcast の 3 テーマで、area・すき間・線の横切り・字の上限・時刻・字の入る広さ・型の形〈段差・表の幅・丸・表の下の空き〉）、字の大きさの部品は `tests/engine/label-size.test.mjs`

## 型のファイルの形

```js
/* 図の型 xxx（…）。データ: …／名前: 箱 …／線 …／決まった動き: reveal＝…・trace＝… */
(function (global) {
  'use strict';
  const MAX_ITEMS = 6; // 上限の数は先頭に定数で書く
  function layout(fig, ctx) { /* … */ return { nodes, edges }; }
  function reveal(fig, parts, opt, ctx) { return [{ items: [{ do: 'pop', on: 'root' }], gap: 0.5 }]; }
  function trace(fig, parts, opt, ctx) { return [ /* 拍 */ ]; }
  global.EP.figures.register('xxx', { keys: ['root', 'items'], traceKeys: ['to'], layout, reveal, trace });
})(typeof window !== 'undefined' ? window : globalThis);
```

| register の項目 | 中身 |
|---|---|
| `keys` | データの項目名（`id`・`type`・`area`・`edit`・`omit` は共通なので書かない）。ほかの項目はエラーになる |
| `layout(fig, ctx)` | 必須。`fig` は場面に書いた図そのまま（書き換えない）。`{ nodes, edges }` を**型の中の名前**（接頭辞なし）で返す |
| `reveal(fig, parts, opt, ctx)` | 任意。決まった出し方。`parts` は layout が返したもの。拍の配列を返す |
| `trace(fig, parts, opt, ctx)` | 任意。決まったたどり方。同じく拍の配列（`parts` は omit の前の形。道が omit で消した所をまたぐと仕組みが止める） |
| `revealKeys`・`traceKeys` | reveal・trace に書ける項目（`do`・`on`・`at` と reveal の `only` は共通） |
| `keep(parts)` | 任意。図の大きさ auto で保たせる形（`{ 名前: 比 }`。大きさに関わらない比にする）。`parts` は型の中の名前の、edit・omit のあとの形（大きくした形のまま。箱が omit で消えていてもよいように書く）。仕組みは比が基準より下がる倍率を使わない（上の「図の大きさ」）。置き場所が狭いと型が自分で減らす寸法（段差・そろえた幅・area から決めた丸）がある型に書く |

### layout が返すもの

- `nodes`・`edges` は今の書き方と同じ形（kind・x・y・w・h・label・sub・icon・lines・shape・thick／from・to・via・fromSide・arrow・dotted・label …）。`id`・`from`・`to`・行の `id` は型の中の名前
- 名前: 空白と `+` を含まない。点で区切ってよい（`1.note`）。箱は意味の名前か 1 始まりの番号（`root`・`1`・`main`）、線は `<from>-<to>`（短くしてよい。tree は `root-1`・`1-next`）。**一覧を型のファイルの先頭のコメントに書く**
- 色は書かない（状態で見た目が決まる）。ステージの中の字は 24px 以上。字と箱は基準の大きさで並べる（area に合わせて大きくするのは仕組み。上の「図の大きさ」）
- 箱は厚み（右下に `ctx.depth` px）を含めて area に収め、箱どうしは座標で `ctx.gap`（= 24＋厚み）以上空ける。見出しの字（kind: 'text'）も箱から 24px 空ける
- 箱の大きさは `ctx.need` で字から見積もる（build の「箱が小さいかもしれない」と同じ計算。✓ の分も入る）
- 入らないとき（数が多い・area が小さい・必須が無い）は、はみ出したまま返さずに `ctx.fail` で止める

### ctx（型に渡す道具）

| 名前 | 中身 |
|---|---|
| `area` | `{ x, y, w, h }`（検証済み。ステージの中）。図を大きくするときは、仕組みが area を 1/k に縮めた置き場所で layout を呼び直す（型は渡された area に合わせて並べるだけでよい。入らなければ ctx.fail で止める） |
| `depth` | 疑似 3D の厚み px（tech は 8。テーマ次第で 0） |
| `gap` | 箱と箱の座標のすき間の下限（MARGIN.gap 24＋depth） |
| `margin` | engine の MARGIN（padX 16・padY 10・gap 24 …） |
| `fitPacket(parts, ids, tok, { ease, reverse, fix })` | trace の札（tok: `{ text, icon }`）が、線 ids の上で check の撮る時刻（1/3・2/3）に箱に重ならないか。重なれば「札「…」が線 … に収まらない」で止める（見方は check と同じ: 箱の外の四角・2px まで許す）。trace の中では、`parts` ではなく edit・omit のあとの形で見る（omit で消えた線は外す）。`fix` は文の直し方の部分（既定は「札の字を短くするか、text を省いてアイコンだけにするか、area を広げる」）。線の長さが型の上限で止まっていて area を広げても伸びないときは、効く直し方だけを書く（tree・hierarchy・gitgraph） |
| `final` | trace・reveal の中だけ。edit・omit のあとの `{ nodes, edges }`（型の中の名前。大きくした図は基準の大きさに戻した形）。線の長さを自分で見積もる型（arch・state）が使う |
| `need({ label, sub, size, subSize, icon, shape, layout, check, kind, lines, lineSize })` | 箱に要る `{ w, h }`（字と枠の余白込み。`check: false` で ✓ の分を取らない。shape は丸 √2 倍・ひし形 2 倍。`kind`・`lines`・`lineSize` も箱と同じに効く〈erd が使う〉。行の頭の札〈PK など〉の分は少なく出る〈1 行約 8px〉ので型で足す。札の無い行に見えない札〈`tagTone: 'none'`〉を付けると、描いた行の高さも札のある行とそろう） |
| `units(s)` | 字の幅（全角 1・半角 0.5）。**英数字は実際より狭く出る**ので、英数字の多い字は型の中で幅を足す（今の型の足し方: arch・state・hierarchy は 1 字ごとに字の大きさ×0.12〈hierarchy は場所があるときだけ広げる〉、swimlane・flowchart は半角 1 字を 0.6〜0.7 字、gitgraph は半角を 1.3 倍、erd は等幅〈`font: 'mono'`〉の英字を 0.65 字〈engine の monoUnits 0.6 字＋0.05〉。第 2・3 回の型は 1 字ごとに字の大きさ×0.12〈table・delta・options・hub のカード〉・0.16〈sequence の参加者〉・0.22〈funnel・pyramid・matrix・screen〉・0.24〈timeline・venn〉・0.25〈hub の丸〉。太字の大きな英字〈「Agent RAG」「GraphRAG」〉は 0.22 以上要った） |
| `text(v)` | `'字'` か `{ label, sub }` → `{ label, sub }`（どちらでもなければ null） |
| `limit(name, list, max)` | 数の上限。超えたら「`<name> は <max> 個まで（<n> 個ある）`」で止める |
| `fail(msg)` | データの間違いで止める。文は「`<場面のファイル>: 図 <id>（<型>）: <msg>`」になり、build が 1 行ずつ出す |
| `local(name)` | `'t.2'` → `'2'`（trace の `to` など、場面に書かれた名前を型の中の名前にする） |
| `id` | 図の id |

エラーの文は「何が・どうなら良いか・今どうなっているか」を 1 文で（例: `branches は 6 個まで（7 個ある）`・`置き場所に入らない（幅。字から見積もって約 1135px 要る / area の幅 700px）`・`heads は列の数（3 個）だけ文字で書く`）。

### reveal・trace が返すもの（拍の配列）

```js
[
  { items: [{ do: 'pop', on: 'root' }], gap: 0.55 },
  { items: [{ do: 'grow', on: 'root-1', dur: 0.5 }, { do: 'pop', on: '1', at: 0.3 }], gap: 0.4 },
  { items: [{ do: 'packet', on: 'root-1', dur: 0.9, icon: 'arrow' }, { do: 'set', on: '1', to: 'done', at: 0.9 }] },
]
```

- `items` は今の motion の部品（pop・grow・count・move・reorder・ripple・type・packet）。`on` は型の中の名前、`at` は拍の頭からの秒
- `{ do: 'set', on, to: '<状態>', at }` は、その時刻に状態を切り替える（そのステップの set と delay になる。1 つの名前に 1 回まで）
- 拍は順に `gap` 秒ずつずれる（省くと 0.45 秒）。`only`・`omit` で中身が空になった拍は詰める
- reveal の線の `grow` は、その線の状態（plain）のまま伸びる（仕組みが set に入れ、その線を最初は出さない）。trace の `grow` は線を隠さず、同じ拍の `set`（active）で光って伸びる
- 同じ名前の同じ動き（場所・伸び・pop）を時刻で重ねない（build がエラー）。ステップの長さは動きに合わせて自動で延びる
- `opt` は場面に書いた `{ do, on, at, ...traceKeys }`。無い名前を指したら仕組みがエラーにする

### trace の約束（どの型も同じ見た目）

- 通った線は `active`（水色に光る）にして残す。札（packet）を流す線は、札と同じ時刻・長さ・ease で `grow` し、`set` で `active` にする（光る線が札と一緒に伸びる）:
  `[{ do: 'packet', on: e, dur, ...tok }, { do: 'grow', on: e, dur }, { do: 'set', on: e, to: 'active' }]`。札を逆向き（reverse）に流す線は、伸びる向きが札と逆なので、札が着いてから `set`（at: dur）で光らせる。札を流さない型（erd）は `set` だけ
- 通った箱は `done`（✓）、着いた箱は `active`。止まる・困った状態の箱（state の stop）は、通っても着いても `problem`（✓ を付けない）。ひし形・点など ✓ の出ない箱は型ごとに決める（波紋だけ・active のまま）
- 札のある線（はい・いいえ など）にも札を流してよい。engine が札を線の札の手前で消し、札の先からまた出す（字を隠さない）。check は札が線の真ん中を通る時刻も撮るので、消えないと「packet が線の札に重なる」で止まる
- 札の字（text）が線に収まらない（check の撮る動きの 1/3・2/3 で箱に重なる）ときは `ctx.fitPacket(parts, 線の名前, tok, { ease })` で止める（arch・state も自分の lineNeed で線を広げてから `ctx.fitPacket` で確かめる。arch は同じ列の縦の線も、area に余りがあれば行のあいだをアイコンの札の分まで広げる）

## テスト（tests/figures/<型>.test.mjs）

`tests/helpers/engine.mjs` の `engine()`（`META`・`EP`）と、`tests/helpers/figures.mjs` の `expandOne(META, figure, sceneExtra)`（size を書かない図は基準の大きさ `'fixed'` で置き換える）・`byId`・`gapOf`・`assertInArea(nodes, area, depth)`・`assertNoOverlap(nodes, gap, depth)`・`assertFigureError(fn, [言葉…])` を使う。線のある型は、線の確かめ（check の DOM の検査と同じ見方を座標で）も使う（`E` は `engine()` が返したもの）:

- `lineCrossings(E, out, { skip, labelW })`: 線がほかの箱・ほかの線の札を横切るところの配列（`skip(箱)` で外す箱。プールの枠など）
- `assertLinesClear(E, out, opt)`: 横切りが無く、線の札がほかの箱（厚みを含む）と札から 8px 以上
- `assertPacketClear(E, out, ids, pw)`: 線 ids の packet（幅 pw。アイコンだけなら `PACKET_BOX.icon`）が動きの 1/3・2/3 で箱にも札にも重ならない
- `edgeGeometries(E, out, { labelW })`: 線ごとの `{ e, geo, label }`（札の四角は engine と同じ `EP.lib.labelBox` の場所に、大きさは `EDGE_LABEL`〈線に乗る丸札〉か `EDGE_LABEL_SIDE`〈labelPos を書いた横の札〉から見積もる。`labelW(字, 線)` で幅を変えられる）
- `assertTracedEdges(step, ids, { packet })`: trace で通った線 ids が `active` で、札と同じ時刻・長さ・ease で伸びる（上の「trace の約束」。`packet: false` は札を流さない型）

確かめること:

- 名前が決まる／既定と決めた area に収まる（厚みを含む）／箱どうしが重ならない（24px 以上）／箱が字より大きい（`META.contentNeed`）／線が箱と札を横切らない
- 数が多すぎる・area に入らない・必須が無いと、場面のファイル名と図の id を含むエラー
- reveal の順・trace の行き先と状態／`META.normalizeScene` のあとの motion が今の部品だけ

全部: `node --test <skill>/tests/`。1 つ: `node --test <skill>/tests/figures/<型>.test.mjs`。

## 第 1 回で足した部品

- 形: box の `shape: 'circle' | 'diamond' | 'cylinder'`（丸は w×h の楕円。w = h で円）。厚みが付き、線は形の縁につながる。字の余白は check が**内側の四角**（丸 1/√2・ひし形 1/2・円柱はふたと底を除く）で測る
- `thick: true`（太い輪郭。BPMN の終了のイベント・フローチャートの終わり。ほかの意味には使わない〈gitgraph の合わさった点は thick ではなく `ring`〈B3〉の白抜きの輪〉）・`solid: true`（輪郭の色で塗りつぶす。字は置かない。UML の開始の黒丸。state が使う）・`state: 'plain'` など（最初の状態）
- 線: `dotted: true`（ずっと点線。伸びる動きも点線のまま。swimlane は別のプールとのやり取りと、データの保管所との線〈BPMN のデータの関連付け〉を自動で点線にする）・`arrow: 'both'`（両向き）・`state`
- 状態 `plain`（✓ の無い普通の見た目。set でも選べる）
- アイコン: `database` `server` `cloud` `queue` `browser` `phone` `gear` `api`

## 第 2 回で足した部品

元の tech（slidegen）の表し方に合わせるために足した。どれも**書いたときだけ効く**（書かない箱・線は第 1 回までと同じ要素・同じ見た目。RAG の動画の静止画は 1 バイトも変わらない）。色はテーマの役の名前だけで書く。build は知らない値と組み合わせの誤りをエラーにする（値の一覧は `ENGINE_META` の `EDGE_TONES`・`EDGE_WEIGHTS`・`END_MARKS`・`EDGE_POS`・`FILLS`・`NODE_TONES`・`FONTS`）。確かめのテストは `tests/engine/lines.test.mjs`（線）と `tests/engine/boxes.test.mjs`（箱）。

線（engine/lib.js の形と engine/edges.js の描き方）:

- `tone: 'gray' | 'accent' | 'ink' | 'warn'`（L1）: 線の色をその色に固定し、**状態で変えない**（Git のツリーの段の色）。active は線の色のまま、外に淡い光（accent・線の太さ＋16px・0.45。箱の光と同じ）。idle・next・problem の点線と ✕、dotted・grow・packet はそのまま効く
- `weight: 'thin' | 'lane'`（L2）: thin は 2px の 1 本（スイムレーンの区切りは `tone: 'gray'` と組む）。lane は縁 ink 12px＋芯 8px（tone の色。省くと ink）の管で、active では縁を 16px に、点線は管のすき間の広い点線。縁と芯は同じ長さで伸びる。lane は `arrow: 'none'` と組む（矢印を付けるとエラー）
- `labelPos: 'on' | 'above' | 'below' | 'left' | 'right'`・`labelSeg: <区間の番号>`（L3）: on（既定）は今の白い丸札。ほかは**枠の無い字**（engine.css の `.elabel.side`。24px・太字・地の色の縁取り。大きさの見積もりは 字の幅＋8px × 32px〈`EP.lib.SIDE_LABEL`。型は写さずに読む〉）を線から 26px 離して置き、線は切らない。札は、線が札の所まで伸びてから進み 0.15 のあいだに出る。labelSeg は区間の番号（0 から。−1＝最後）で、その区間の真ん中に置く（省くと線の長さの真ん中）。横の札の所では packet を消さず、check も札を通る時刻を撮らない（`EP.lib.isOnLabel`）。縦の線の横の札（26px）は、字のある packet（幅の半分が 26px を超える）と重なるので、縦の線の packet はアイコンだけにする
- `fromEnd`・`toEnd: 'one' | 'many'`（L4）: 線の端の記号。one＝端から 16px の所に線を横切る 28px の短い線、many＝端から 28px の 1 点から 3 本（真ん中と ±16px）に開いて端に着くカラスの足。線と同じ状態の色・太さで、始まりの記号は伸び始めに、終わりの記号は伸びきる直前に出る。`arrow: 'none'` と組む（記号は線の端に描くので、箱に着けるなら `fromGap`・`toGap: 0`）
- `curve: <px>`（L5）: 2 点を結ぶ 2 次ベジェを 24 区間の折れ線にする（pointAt・grow・packet・横切りの検査はそのまま効く）。curve は弧の頂点と弦の真ん中のへだたり。正は進む向きの左（左→右なら上、右→左なら下）。矢印は弧の終わりの向きで、線は弧に沿って矢印の分だけ短い。via と一緒には書けない（エラー）。labelSeg も書けない（弧の札は真ん中）
- `fromSide`・`toSide: 'c'`（L6）: 線の端を箱の真ん中にする（gap・shift は効かない。via があっても真ん中）。線は箱の下の層に描くので、箱の縁から内側は隠れる（丸い点へ斜めに入る線）。線の横切りの検査（check・`lineCrossings`）は自分の両端の箱を外して見るので、c の端の箱は横切りにならない
- `font: 'mono'`（L7。線）: 札の字をテーマの等幅（`--mono`）に。字の幅の見積もりは `EP.lib.monoUnits`（半角 0.6 字。共有の `textUnits` の値は変えない）

箱（engine/nodes.js・engine/shapes.js・engine.css）: `fill`（B1 面の塗り。状態で塗りを変えない）・`tone`（B2 輪郭や字の色 warn・gray・muted）・`ring`（B3 丸の輪）・`shape: 'flag'`（B4 旗。とがりの深さは高さ×0.35〈`EP.lib.flagTip`〉、字の余白はとがりを除いた四角で測る、線は四角の辺〈左・上・下〉につなぐ）・`kind: 'table'`（B5 表）・`font: 'mono'`（B6）・`aside: { id, text }`（B7 右に寄せた字）・`tagTone`（B8 枠の札の色）・`radius`（B9 角の丸み）・`stack: true`（B10 束）・solid の丸は厚みなし（B11）。見た目と決まりは仕様（作った人の作業メモ「型の直し-元に合わせる-仕様」の「2. エンジンに足す部品」。公開していない）

まとめで足した仕組み（型の担当からの依頼）。どれも書いたとき・その形のときだけ効き、RAG の動画は変わらない（テストは `tests/engine/main-fixes.test.mjs`・`tests/scripts/jitter.test.mjs`）:

- 行の札の `tagTone: 'none'`: 見えない札（`visibility: hidden`。場所だけ取る）。札の無い行を札のある行と同じ高さ・同じ字の頭にそろえる（erd は図に PK・FK があれば、札の無い列に付ける）。書けるのは行だけ（`META.LINE_TONES`）で、箱の枠の札・バッジには書けない
- 表（kind 'table'）の ✓ の場所: 同じ場面のどれかの表が done になるなら、全部の表で帯の名前の左に ✓ の場所を取る（`EP.nodes.reservesCheck`。done になる表だけ名前が約 30px 右へずれていた）。build の「箱が小さいかもしれない」も同じ見積もり
- pop の `lead: true`: 同じステップの delay が pop より遅くても、見える側への切り替えを pop の時刻から始める（見た目〈塗り・光〉の切り替えは delay のまま。`EP.motion.visStart`）。型の reveal の pop に、同じステップのより遅い delay（trace の set・自分で書いた delay）があると、仕組みが自動で付ける（それまでは pop が効かず delay の時刻まで出なかった。build も check も黙って通っていた）。自分で書いた pop には付かない（書き終えた作品の途中のコマを変えない）。線の grow は今も grow の時刻が delay に勝つ
- same-frame の「ラスタの揺れ」に、差 1/255 だけで画素の 0.5% 以下の段を足した（半透明の大きな面が出る途中の合成の揺れ。スイムレーンのデータの帯で 1199 画素。`scripts/lib/jitter.mjs`）

## 第 3 回で足した部品

第 2・3 回の型（gantt・timeline・venn・funnel・pyramid・dfd）と swimlane の data のために足した。どれも**書いたときだけ効く**（書かない箱は前と同じ要素・同じ見た目）。確かめのテストは `tests/engine/parts-time.test.mjs`（帯・半透明・重なってよい印）と `tests/engine/trapezoid.test.mjs`（台形・accentDeep）・`tests/engine/open-store.test.mjs`（開いた長方形）。

- 帯 `kind: 'span'`（gantt の帯・timeline の軸）: `{ id, kind: 'span', x, y, w, h, fill, label, size, radius, dotted }`。横長（w ≥ h）は左から右へ、縦長は上から下へ `grow` で伸びる（grow を書かなければ最初から全部）。塗りは書いたまま（既定 accent。idle は白に寄せて点線の縁、active は縁と光）、厚みなし、中の字は伸びきる直前に出る。`dotted: true` は塗らずに真ん中の点線（目盛りの区切り）。dotted は span だけに書ける（build がエラー）
- 塗りの名前 `warnTint`（淡い警告の色。`fill` に書ける。gantt の「12 時間 error のまま」）
- `translucent: true`（`shape: 'circle'` の箱だけ）: 半透明の円。厚みなし、plain は縁なし（venn の円）
- `overlap: true`: 重なってよい印（gantt の区切りの点線・行の境、timeline の軸）。translucent と overlap の箱は、check と build の重なり・余白・線の横切りの検査から外す（`inspect.js` の `free`）。ほかの箱は今までどおり検査する
- 形 `shape: 'trapezoid'`（上が狭い台形。pyramid）・`'trapezoid-down'`（下が狭い台形。funnel）: 片側のずれは高さ×0.5（`EP.lib.trapSlant`）、角は 8px 丸める（とがった角は影が揺れて same-frame が通らない）、字の余白は両側の斜めを除いた四角で測る
- 塗りの名前 `accentDeep`（accent を ink へ半分寄せた濃い水色。字は白）: funnel・pyramid の 4・5 段を、元の絵と同じ水色の系統の濃淡（white → accentTint → accent → accentDeep → ink）だけで並べるため。灰の `muted` を段に挟むと、使われていない段（idle・dim）と同じ見た目になる（`tests/figures/funnel.test.mjs`・`pyramid.test.mjs` が単調に濃くなることを見る）
- 形 `shape: 'open'`（左右が開いた長方形。dfd の保管所・swimlane の data）と `head`（仕切りの左の字。open の箱だけ）: 上下 2 本の横線と左の縦の仕切りだけを描き、左右の縦線は描かない（元の slidegen の `visual-common.mjs` の openRect「円柱にしない」・`visual-flow.mjs` の dfd）。面は強調の色（active）のときだけ塗り、白（plain・idle・done）は塗らない（元の絵は線だけ。白で塗るとスイムレーンの灰の帯の上で閉じた四角に見える。`nodes.openFillAlpha`）。厚みは付けない（右の厚みが閉じた辺に見える）。swimlane の `type: 'data'` も同じ形（仕切りなし。元の試し 01 の「申込記録」）。swimlane の `type: 'store'` と arch の保管所も、`storeShape`・`shape` の `'open'` でこの形にできる（下の「保管所の形」）。仕切りの左の幅は head の字（等幅の見積もり）＋左右 16px（`EP.lib.openHeadW`）、字の余白は仕切りの右で測る。確かめのテストは `tests/engine/open-store.test.mjs`

## 気をつけること

- ひし形の中の字は外の幅の半分に収まる（「OK？」28px でも幅 220 要った）。英大文字は `units` の見積もりより広いので、check の「余白が足りない」で確かめる
- 線の札（edges の label）は箱から 8px 以上。短い線に札を乗せると近づきやすい（矢印の先の三角の分も短くなる）
- check の動きの途中の検査は move・pop・packet・reorder の 1/3 と 2/3 だけを撮る。動く箱は nodes の後ろに書いたほうが上を通る（下を通るのは数えない）
- packet どうしの重なりは数えない（同じ線を同時に走らせると重なって見える）
- 線の横切りの検査は、形の中に入ったときだけ数える（丸・ひし形の角の外を通る線は横切りにならない）。重なりは外の四角で見る
- 線の札は線の真ん中に乗るが、線は先の矢印の分（14px）短いので、札は始点の箱へ 7px 寄る。札のある線の箱のあいだは「札の幅＋2×（厚み 8＋8＋7）＋2」px 以上取る（arch の `labelRoom`）。札の大きさは engine.css の `.elabel`（字 21px・左右の余白と縁 約 32px・高さ 38px）
- packet（engine.css の `.pkt`。高さ 44px・アイコンだけで 44px 四方・字は 24px＋余白 36px）は、check が動きの 1/3・2/3（inOut で線の約 15%・85% の所）で撮る。端の箱と自分の線の札に重ならないよう、線（矢印の分を引いた長さ）は、アイコンだけで約 109px、札のある線で（22＋札の幅/2＋4）÷0.352 px 以上要る（arch・state の `lineNeed`）。短い線は `ease: 'out'` にすると撮る時刻に箱から離れている（swimlane・flowchart）。自分の線の札とは、engine が札の手前で消すので重ならない（check は札を通る時刻も撮る）
- 字だけの箱（kind: 'text'）は中の余白が 0 で、字が箱の縁に接している。線をつなぐときは `fromGap`・`toGap` を 16 ほどにする（gitgraph の段の名前から出る線）
- 箱の中身は縦の真ん中にそろう。同じ高さの箱に行の数や札（PK・FK）の数の違う中身を並べると、見出しの高さが数 px ずれる。erd は表（kind 'table'。見出しは表の上に詰める）を段の上の端にそろえ、高さは行の数で取る（図に PK・FK があれば、札の無い行に見えない札を付けて札の行の高さにそろえる）。行の数が同じ表は同じ高さで、名前と各行の y がそろう
- gitgraph: 段は色の違う太い管（既定は上から muted〈main〉・accent・warn・ink。書いた色とは重ならない）、コミットは段の色の丸い点、合わさった点は行き先の段の色の白抜きの太い輪。分かれる線は元の点の右から出て半列右で斜めに下り、合わさる線は合わさる点の半列手前で斜めに上がる（下りる）。直角に折らない（main と枝が長方形の枠に見える）。分かれる線の横の部分は元の段の色（`headTone`）。点の名前は点の下で段ごとに同じ高さ、段の名前は左の等幅の太字 40px（最初の列は名前の列の 24px 右で、幅が余れば名前と点をまとめて真ん中へ。列の間隔の上限は 280px）。tag は点の真上の旗（塗りは ink。段に ink があれば accentTint）、note は図の上の帯の札から点線で点へ。merge は上の段から下の段へも書ける（from の先頭がもう branch の祖先なら止める）。段をまたぐ線は同じ段の線より先に書く（線は書いた順に重なる）
- 数を数える型（chart・numbers）: 数は隠れているあいだに 0 にしてから数えるので、一度 reveal で出したカードを only なしの reveal で出し直すと、0 から数え直す（出したカードは only から外す）。灰の枠（frame）は状態で色を変えないので、強調は ripple とほかを dim にするやり方で
- 第 2・3 回の型（table・delta・options・contrast・hub・flow・cycle・dfd・overview・sequence・gantt・timeline・chart・numbers・funnel・pyramid・matrix・screen・venn）のデータの形・名前・既定の動き・上限・元の絵は `references/expression-patterns.md` の表。型ごとの細かい決まりは型のファイルの先頭のコメント
- flowchart: 開始は先頭・終わりは最後だけ、分かれるのは判断だけ（判断からは 2 本以上、処理・開始からは 1 本）。同じ側の戻りの線が 1 つの箱を共有するときは、つなぐ所を 14px ずつ上下にずらす（出る線が上・入る線が下）。線の札は線の横の字（yes は右・戻りの線は縦の部分の外側・出口は上）。note は箱の外の灰の等幅の注記（箱の左。左の戻りの線が通る段は右。右にも出口か戻りの線があるとエラー）、箱の中の 2 行目は sub。処理・開始・終わりの箱は幅がそろう。yes の線は札を段のあいだの真ん中に置くため、まっすぐのまま折れ点が 1 つある
- swimlane: 枠と区切りは細い灰（区切りは tone gray・weight thin、名前の列の縦線は無い）。dataLane でいちばん下に薄い灰の帯 band.N（今はプールの枠の 16px 内側。check の「囲む枠の内側の線から 16px」のため）。`changed: true` で「変わる」の札（changeTag で字を変える）。線の札は線の横の字。別のレーンへは横に出て上から入る線を先に使い、箱の上下の辺には入る線を 2 本まで。線の通し方は後戻りして探し、升目の上で交わらない形を選ぶ。レーンの名前は 28px で、area に入るときはレーンの高さがそろう（3 レーン＋データの帯〈ゲートウェイ・名前・戻りの線あり〉は高さ約 689px 要る）
- erd: 数は線の端の記号（1＝短い縦線・多＝カラスの足。`<線>.from`・`<線>.to` の札は無い）。線は 1 の側の表から伸びる。隣は真っすぐ・違う段の違う列は Z・同じ段の飛び越しはコの字（段のあいだを通る）。関係の名前は線の横の字（横の線は上・縦の線は右・折れ線は横の区間の上）。下の段の表のつなぐ所は、同じ列の上の表のつなぐ所から 40px 以上ずらす。`change: 'new'|'changed'` で太い輪郭＋右上の札「追加」「変更」
- tree: note は理由の箱の右の根拠の字（aside。名前 n.note、only で後から出せる。`{ label, sub }` で書くとエラー）、3 列目の箱は next（n.next・線 n-next・見出し head.next）。next が 1 つも無ければ 2 列で、理由の箱が area の右の端まで伸びる。結論は ink の塗りで、trace では波紋だけ（✓ を付けない）
- hierarchy: 段ごとの塗り（根 ink・1 段目 accentTint・2 段目から下は白で字は 600）。down の根は max(380, 1 段目でいちばん広い箱×1.3)。4 段では根の高さが 80px まで詰まる。trace では根は波紋だけ
- arch: 線は横と縦だけ（高さのそろわない隣の列へは列のあいだで折れる直角の折れ線。1 つの辺の n 本は辺の (i+1)/(n+1) に散らし、縦の区間が重なる折れ線は 14px ずらす）。札は横の線は上・縦の線は右・折れ線は最後の横の区間の横・行きと帰りは上の線が上で下の線が下。store は `place: 'base'`（既定。列の下の横長の円柱へ真下に線を下ろす）か 'column'。箱に `stack`（束）・`note`（箱の下の灰の字 <id>.note）・`mono`。3 段の列と図の下の円柱は既定の高さ 600px に入らない（area を 630px に。束の箱・2 行の円柱・そこへ下りる札つきの線まであると約 633px 要り、630px にも入らない）
- 保管所の形（swimlane・dfd・arch）: 図ごとに `storeShape: 'cylinder' | 'open'`、箱ごとに `shape`（箱が勝つ）。資料に合わせて円柱（BPMN・データベース）か左右が開いた横長の長方形（元の tech・DFD）を選ぶ（2026-12-09 user「可変にして資料によるやろ」）。既定は前のまま（swimlane の `type: 'store'` と arch は円柱、swimlane の `type: 'data'` と dfd は開いた長方形）。図の storeShape は swimlane の `type: 'data'` を変えない（変えるなら箱の shape）。shape は保管所の箱だけに書ける（ほかはエラー）。見本 07 は元の tech に合わせて `'open'`。dfd の円柱は仕切りが無いので id を名前の前に 1 行で（「D1 索引」）、arch の開いた長方形はふたと底が無いので列の箱と同じ高さ
- dfd: level 0 で斜めの線の札が線にかかる（傾き×札の幅の半分が線からの離れ 26px を超える）ときは、四隅の外の箱を丸の側へ寄せて線を寝かせる（札が入るなら四隅のまま）
- state: 往復は上下の弧（行きは上・帰りは下）、先へ飛ぶ線は上の弧、戻る線は下の弧、往復の無い右隣はまっすぐ。下の段の状態から上の段の別の列へは斜めのまっすぐな線（間の箱を横切るならエラー。下の段どうしは via で足す）。`start: { to, label }` で丸の上の字（start.label）、transitions に `dotted`、stop は最初から warn の輪郭、角は 24px。縦・斜めの線の横の札には字の札が重なるので、そこを通る trace はアイコンだけ
- 線の横の札（labelPos。engine.css の `.elabel.side`）は 24px・高さ 32px（スキルの決まり「字は 24px 以上」。21px・高さ 28px から上げた）。図を大きくすると倍率の分さらに大きくなる（`labelSize`）。型の札の見積もりは `EP.lib.SIDE_LABEL` を読む（写した数を持たない）。上げたことで、上下 2 段ずつの弧の state は既定の高さ 600px に入らなくなった（約 623px。area を 630px に）。線に乗る丸札（`.elabel`）は 21px のまま（RAG の動画の札）
