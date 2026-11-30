---
name: ai-image-gen
description: Vercel AI Gateway を利用して画像生成を行うスキル。FLUX, Imagen, gpt-image, Seedream, Recraft, Grok Imagine などゲートウェイで配信される全画像モデルから動的に選択可能。「画像生成」「AI画像」「イラスト生成」「image generation」「flux 生成」「imagen 生成」「サムネ生成」などで起動する。
allowed-tools: Bash(node *), Bash(curl *), Bash(ls *), Bash(mkdir *), Bash(open *), Read(*), Write(*)
---

> 配布版の注意: 本文の `~/.claude/skills/ai-image-gen/` は、このスキルが置かれているフォルダ（起動したときに示される Base directory）に読み替える。`npx skills add` で入れた場合はそのままで動く。

# AI Image Generation Skill (Vercel AI Gateway)

## OpenAI 系（openai/*）は Codex で生成する（2026-11-23〜）

`--model openai/...` を指定すると、**Codex が入っていてログイン済みなら** Vercel AI Gateway ではなく **Codex の組み込み `image_gen`** で生成する（`scripts/codex-route.mjs`）。ChatGPT の利用枠を使うので、API キーも Gateway の残高も要らない。Codex が無い・未ログインのときは、自動で Gateway で生成する（2026-11-29〜）。1 枚ごとに別の `codex exec` を立てて同時に進める（`--workers 3`。部品は同梱の `scripts/lib/codex-gen.mjs`）。

- **モデル・品質・大きさは選べない**（組み込み `image_gen` の引数はプロンプト・参照画像・透過背景だけ）。`--quality` などは無視し、その旨を表示する。`--aspect` はプロンプトの言葉で頼む（16:9 は約 1672×941 で返る）
- `edit` も同じ経路（入力画像と `--ref` を参照画像として渡す）
- 従来どおり Gateway を使う: `--via gateway`（または `AI_IMAGE_GEN_VIA=gateway`）。OpenAI 以外のモデル（FLUX・Imagen など）は今までどおり Gateway
- Codex のサンドボックスの中から呼ぶ場合、子の codex が通信できないので権限の昇格で実行する

Vercel AI Gateway の OpenAI 互換エンドポイントを使い、複数プロバイダの画像モデルを単一APIで利用するスキル。
モデル一覧はゲートウェイから動的取得するため、新モデル対応は即時反映される。

CLI: `node ~/.claude/skills/ai-image-gen/scripts/gen.mjs`

## セットアップ

API キー（`AI_GATEWAY_API_KEY`。Recraft の SVG は `RECRAFT_API_TOKEN`）は、要るときに次の順で探す（`scripts/lib/keys.mjs`）。

1. 環境変数
2. スキル直下の `.env`（これまでの置き場所）
3. 保存済みのキー（Mac はキーチェーン、それ以外は `~/.config/classlab-skills/keys.env`）
4. どこにも無ければ **OS のダイアログ（入力は伏せ字）で受け取り、保存して次回から使う**

キーをチャットで聞かない（会話の記録に残るため）。ダイアログが出せない環境では、表示される手順で環境変数か `~/.config/classlab-skills/keys.env` に書いてもらう。API キーは https://vercel.com/[team]/~/ai-gateway/api-keys から発行する。

## 重要: アスペクト比指定は `--aspect` ショートカットを使う

`openai/gpt-image-2` などはネイティブで 16:9 をサポートせず、`1024x1024` / `1024x1536` / `1536x1024` のみ受け付ける。**`--aspect 16:9`** を指定すれば自動的に以下を行う:

1. ネイティブ近似サイズ（16:9 なら `1536x1024`）で生成
2. **プロンプトに「上下に 18% 以上の余白を確保、主要要素は中央 70% に配置」を自動追記**
3. macOS `sips` で 16:9 に整形（**既定は letterbox** = 余白を加える方式）

```bash
# 推奨: --aspect ショートカット (letterbox = 情報欠落ゼロ)
node scripts/gen.mjs generate "..." --model openai/gpt-image-2 --aspect 16:9

# crop に切替 (端の要素が見切れる可能性あり、見栄え優先のとき)
node scripts/gen.mjs generate "..." --model openai/gpt-image-2 --aspect 16:9 --final-mode crop

# letterbox 背景色を指定 (デフォルト白)
node scripts/gen.mjs generate "..." --aspect 16:9 --final-bg F8F4EA
```

対応アスペクト: `16:9` / `9:16` / `4:3` / `3:4` / `1:1`

### `--final-mode` の選択指針

| モード | 挙動 | 適する場面 |
|---|---|---|
| `letterbox` (既定) | 上下/左右に背景色の帯を加えて目標サイズへ。**情報欠落ゼロ** | 構造図・図解など情報が重要な画像 |
| `crop` | 中央を center-crop。元構図に近いが端は切れる | 風景・写実イラストで構図的に中央へ寄せたい時 |

後処理は macOS 専用（内部で `sips` を呼ぶ）。非 macOS では一度警告して以後スキップ。

## 重要: 動作フロー

ユーザーから画像生成依頼を受けたら、**必ず以下の手順**で進める:

### ステップ 1: モデル一覧を取得

```bash
node ~/.claude/skills/ai-image-gen/scripts/gen.mjs models
```

カテゴリ別（写実 / イラスト / 編集 / 高速）に整理してユーザーへ提示する。

### ステップ 2: モデルとパラメータを提案

プロンプトの内容に応じて最適なモデル候補を 1〜3 個提案:

- **写実・人物・広告クリエイティブ** → `bfl/flux-2-pro`, `bfl/flux-2-max`, `google/imagen-4.0-ultra-generate-001`
- **高速・反復・プロトタイピング** → `bfl/flux-2-klein-9b`, `bfl/flux-pro-1.1`, `google/imagen-4.0-fast-generate-001`
- **テキスト入り画像（タイポ重視）** → `bfl/flux-2-flex`, `openai/gpt-image-2`, `recraft/recraft-v4-pro`
- **ロゴ・ベクター調・SVG的** → `recraft/recraft-v4`, `recraft/recraft-v4-pro`
- **画像編集・参照画像（multi-ref）** → `bfl/flux-2-pro`, `bfl/flux-kontext-max`, `openai/gpt-image-2`
- **多様なスタイル・ユニーク** → `xai/grok-imagine-image-pro`, `bytedance/seedream-5.0-lite`

末尾に確認文を付ける:

```
---
{model} で {size}, n={n} で生成しますか？
別モデル / サイズ指定があれば教えてください。
```

### ステップ 3: 生成実行

承認後、生成コマンドを実行する:

```bash
node ~/.claude/skills/ai-image-gen/scripts/gen.mjs generate \
  "プロンプト本文" \
  --model bfl/flux-2-pro \
  --size 1024x1024 \
  --n 1 \
  --out ./output/
```


完了後、保存先パスをレスポンスする:

```
✓ 生成しました
保存先: /absolute/path/output/img-20260425-103045-1.png
```

## コマンドリファレンス

### モデル一覧取得

```bash
node scripts/gen.mjs models                      # 全画像モデル
node scripts/gen.mjs models --provider bfl       # プロバイダフィルタ
node scripts/gen.mjs models --json               # JSON 生出力
```

返却項目: `id`, `name`, `owned_by`, `description`, `pricing`

### 画像生成

```bash
node scripts/gen.mjs generate "<prompt>" [options]
```

オプション:

| フラグ | 既定値 | 説明 |
|--------|--------|------|
| `--model <id>` | （必須） | 例: `bfl/flux-2-pro`, `openai/gpt-image-2` |
| `--size <WxH>` | `1024x1024` | 例: `1024x1024`, `1792x1024`, `1024x1792` |
| `--final-size <WxH>` | （未指定） | 後処理の sips center-crop ターゲット (例: `1536x864` で 16:9 出力)。macOS 専用 |
| `--n <int>` | `1` | 生成枚数（モデルにより上限あり） |
| `--out <dir>` | `./output/` | 出力ディレクトリ（自動作成） |
| `--prefix <str>` | `img` | ファイル名プレフィクス |
| `--quality <str>` | （未指定） | gpt-image系: `low`/`medium`/`high`/`auto` |
| `--style <str>` | （未指定） | 一部モデル: `vivid`/`natural` 等 |
| `--seed <int>` | （未指定） | 再現性が必要な場合 |
| `--ref <path>` | （未指定） | 参照画像ファイル（multi-ref対応モデル） |
| `--json` | false | レスポンスJSONを表示 |

### 画像編集（リファレンス画像つき）

`flux-kontext-*`, `flux-2-pro`, `gpt-image-2` などが対応:

```bash
node scripts/gen.mjs edit ./input.png "編集指示" \
  --model bfl/flux-kontext-max \
  --out ./output/
```

## 出力形式

- 画像はローカルディスクに PNG で保存される（base64デコード）
- ファイル名: `{prefix}-{YYYYMMDD-HHmmss}-{index}.png`
- 同時に `.json` メタデータファイル（プロンプト、モデル、シード等）を保存

## 利用可能モデル（2026-04 時点 参考一覧）

ゲートウェイから動的取得されるため、これは目安。常に `models` コマンドで最新確認すること。

| プロバイダ | モデル例 |
|---|---|
| Black Forest Labs | flux-2-pro, flux-2-max, flux-2-flex, flux-2-klein-{4b,9b}, flux-kontext-{pro,max}, flux-pro-1.1, flux-pro-1.1-ultra, flux-pro-1.0-fill |
| OpenAI | gpt-image-1, gpt-image-1-mini, gpt-image-1.5, gpt-image-2 |
| Google | imagen-4.0-{fast,generate,ultra}-generate-001 |
| ByteDance | seedream-4.0, seedream-4.5, seedream-5.0-lite |
| Recraft | recraft-v2/v3/v4/v4-pro |
| xAI | grok-imagine-image, grok-imagine-image-pro |
| Prodia | flux-fast-schnell |

## トラブルシューティング

### 401 Unauthorized
→ キー（環境変数・`.env`・保存済み）を確認。保存済みのキーを入れ直すときは、Mac は `security delete-generic-password -s classlab-skills -a AI_GATEWAY_API_KEY`、それ以外は `~/.config/classlab-skills/keys.env` の該当行を消してから実行し直すとダイアログが出る

### 400 Invalid model
→ `models` コマンドで現行ID再確認（モデル名は変わることがある）

### 413 / size error
→ モデル毎に対応サイズが違う。まず `1024x1024` で試す

### サイズ・パラメータ未対応エラー
→ プロバイダ依存なので `--quality` 等を外して再試行
