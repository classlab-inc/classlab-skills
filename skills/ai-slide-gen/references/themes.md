# テーマ（デザインのテイスト）

型（レイアウト）とテーマ（テイスト）は分かれています。40 種の型とバリエーションは、どのテーマでも使えます。資料ごとに `deck.json` の `theme` でテーマを選びます。

| テーマ | テイスト | 見本 |
|---|---|---|
| `sunrise` | 明るい地の端に淡いにじみ、英字ラベル、ブルー＝これまで／アンバー＝ANACHRO、表紙と締めは朝日。参考: Gaudiy 2022 年版 | `themes/sunrise/gallery/pattern-book.pdf` |
| `pop`（既定） | 黄色×緑×黒い輪郭線のフラットなイラスト、黄色の下線と帯、全面黄色の表紙。参考: 自社のサービス紹介資料 | `themes/pop/gallery/pattern-book.pdf` |
| `tech` | 白地にごく薄い方眼、濃紺の細い線の図、見出しの左に青の縦線と等幅の英字ラベル、人物なし、表紙と締めは濃紺。エンジニア向けの設計説明・障害報告・方式比較。参考: 社内のジョブ制御ガイド（2026-11-26） | `themes/tech/gallery/pattern-book.pdf` |

```json
{ "title": "…", "theme": "pop", "product": "住所照合サービス", "slides": [ … ] }
```

- `theme` を省くと `config.json` の `defaultTheme`（`pop`）になる。
- `product` は型の既定の文言（「〇〇 導入後」「〇〇 が担う範囲」など）に入るサービス名。省くとブランド名（ANACHRO）。

## フォルダ構成

```
ai-slide-gen/
├── config.json                 … 全テーマ共通: 既定のテーマ、生成サイズ、モデル、文字量の上限、禁止表現、1 枚あたりの費用
├── brands/anachro/             … ブランド: 名前・会社名・ロゴ（透過版）・ブランド画像
└── themes/<id>/
    ├── theme.json              … 色の役割・部品の言い回し・背景・共通スタイル文・予約領域・ロゴの重ね方・参照画像
    ├── layouts.mjs             … （任意）このテーマで構図を変える型（表紙・締めなど）
    ├── guideline.md            … このテーマのデザインガイドライン
    ├── reference/              … （任意）参照画像
    ├── examples/               … 見本の deck.json
    └── gallery/                … パターン集（pattern-book.pdf・pattern-index.jpg・thumbs/）
```

## theme.json の中身

| 項目 | 意味 |
|---|---|
| `brand` | 使うブランド（`brands/<id>/`） |
| `deckKind` | （任意）プロンプトの「16:9 の○○のスライド」の○○。省くと「営業資料」。tech は「技術資料」 |
| `colors` | 色の役割ごとの `{ name, hex }`。役割は下の表 |
| `steps` | 段階の色 5 つ（薄い → 濃い）。流れ・日程表・ピラミッド・ファネル・ロードマップで使う |
| `phrases` | 部品の言い回し。下の表 |
| `backgrounds` | 地の描き方。`light`・`dark`・`plain` など（型が `bg` で選ぶ） |
| `style` | すべてのプロンプトの末尾に付ける共通スタイル文 |
| `zones` | 予約領域（`footer`・`cover`・`closing`）の範囲と説明文 |
| `zoneFill` | 予約領域を何で埋めるか（明暗ごと） |
| `overlay` | ロゴとページ番号の重ね方。フッターは `layout: right`（右下にまとめる）か `split`（左にロゴ・右にページ番号・上に線）。ロゴは `logos`（左から順に並べる。各項目は `logo`・`height` と色違いの選び方 `bg`＞`color`＞`light`/`dark`）、`logoGap`（ロゴと区切り線の間）、`divider`（区切り線の太さ・高さの比・明暗ごとの色）。1 つだけなら従来どおり `logo`＋`height` でもよい |
| `useReference`・`references`・`referencesByLayout`・`referenceInstruction` | 参照画像を既定で渡すか、どの画像を渡すか、渡すときの指示 |
| `zoneFill`・`limits`・`forbiddenWords` | （任意）共通設定の上書き・追加 |

### 色の役割

| 役割 | 意味 | sunrise | pop |
|---|---|---|---|
| `text` | 見出し・本文 | 濃紺 | 黒 |
| `muted` | 補足 | 灰色 | 濃い灰色 |
| `before` | これまで・課題 | ブルー | 濃い灰緑 |
| `sol`・`sol2` | サービス・解決（と濃い側） | アンバー・オレンジ | 緑・濃い緑 |
| `solTint` | 解決の薄い面 | 薄いアンバー | 薄い緑 |
| `hi`・`hi2` | 強調（マーカー・番号・下線） | アンバー・オレンジ | 黄色・濃い黄色 |
| `onSol` | 解決の色の上の文字 | 白 | 白 |
| `surface` | カードの面 | 白 | 薄い灰色 |
| `ghost` | 大きく薄い飾りの文字 | ごく薄い灰色 | ごく薄い灰色 |
| `subOnDark` | 暗い地の上の補足 | 淡い灰色 | 淡い灰色 |
| `warn` | （任意）障害・警告（図の型の停止・✕印・止めた状態） | 無し＝既定の赤 #E6245A | 無し＝既定の赤 #E6245A |

### 部品の言い回し（phrases）

| 項目 | 意味 |
|---|---|
| `label` | 英字ラベルの描き方。空にすると英字ラベルを使わない（pop） |
| `headingDeco` | 見出しの飾り（pop は黄色の太い下線） |
| `marker` | マーカー強調の線 |
| `card`・`shadow` | カードの描き方と影 |
| `icon` | アイコンの描き方 |
| `arrow`・`dashedLine` | 矢印・点線 |
| `picture`・`pictureInCard`・`pictureBackdrop`・`future` | 写真かイラストか、その描き方、既定の場面 |
| `glow` | 構成図の中央の円の周りの飾り |
| `solFill` | 解決の色で塗る面の塗り方（グラデーションか平塗りか） |
| `hiRange` | 章扉の番号・大きな数字の色 |
| `kpiNumber`・`kpiColor` | 大きな数字の描き方（形容の形と名詞の形） |
| `banner` | 下部の帯（`banner` の項目）の描き方 |
| `beforeTag`・`afterTag` | 「これまで」「導入後」のラベル |
| `quoteMark`・`checkMark` | 引用符・チェック印 |

## 新しいテーマの作り方

1. 見本の資料（PDF・画像）を新しい空のフォルダに写し、`pdftoppm` で画像に描き出して見る。
2. 主要な色を実測する（例: `magick page.png -colors 8 -format %c histogram:info:-`）。役割ごとに色を決める。
3. `themes/<id>/theme.json` を作る。既存のテーマを写して、色・言い回し・背景・共通スタイル文・予約領域・フッターを書き換える。
4. 表紙や締めの構図が既存と違うなら、`themes/<id>/layouts.mjs` で上書きする（`themes/pop/layouts.mjs` が例）。
5. イラストや写真のタッチを見本に寄せたいなら、見本のページ画像を `reference/` に置き、`useReference: true` と `references` を書く。
6. `cd scripts && node --test tests/*.test.mjs` を通す（新しいテーマの名前をテストの「テーマの切り離し」に加えると、他テーマの色名が残っていないかを確かめられる）。
7. 数枚で試作して目で確かめ、全パターンのパターン集を作る（`themes/<id>/gallery/`）。
8. `themes/<id>/guideline.md` を書く。

型を足すときは、テーマ固有の色名を書かず、`v.text`・`v.sol`・`v.p.card` のように役割と言い回しだけを使う（`scripts/lib/vocabulary.mjs`）。
