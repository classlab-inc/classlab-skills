---
name: ai-gateway-llm
description: "Vercel AI Gateway 経由で Claude 以外の LLM（GPT・Gemini・Grok・DeepSeek など）を呼ぶ。セカンドオピニオン、モデル比較、画像・PDF の読解、Web 検索付きの回答。「GPTに聞いて」「Geminiに聞いて」「別のAIの意見」「モデル比較」などで起動。画像生成は ai-image-gen。"
allowed-tools: Bash(node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs *), Bash(node ~/.claude/skills/ai-image-gen/scripts/gen.mjs *), Bash(git diff *), Bash(jq *), Read(*)
---

> 配布版の注意: 本文の `~/.claude/skills/ai-gateway-llm/` は、このスキルが置かれているフォルダ（起動したときに示される Base directory）に読み替える。`npx skills add` で入れた場合はそのままで動く。

# AI Gateway LLM Skill（別プロバイダの AI を呼ぶ）

Vercel AI SDK v7 の `generateText` を AI Gateway 経由で呼び、1 つの API キーで 30 社以上の言語モデルを使うスキル。
モデル一覧はゲートウェイから動的に取得するので、新しいモデルにもすぐ対応できる。

CLI: `node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs`

## セットアップ

**API キーは ai-image-gen スキルと共有する**。次の順に探し、最初に見つかったものを使う:

1. 環境変数 `AI_GATEWAY_API_KEY`
2. `~/.claude/skills/ai-gateway-llm/.env`（このスキル専用のキーを使いたい時だけ作る）
3. `~/.claude/skills/ai-image-gen/.env`
4. 保存済みのキー（Mac はキーチェーン、それ以外は `~/.config/classlab-skills/keys.env`。ai-image-gen・ai-slide-gen と共有）
5. どこにも無ければ **OS のダイアログ（入力は伏せ字）で受け取り、保存して次回から使う**（`scripts/lib/keys.mjs`）

キーをチャットで聞かない（会話の記録に残るため）。

`node_modules` が無い環境（別 PC など）では最初に一度だけ `cd ~/.claude/skills/ai-gateway-llm && npm install` を実行する。

## 重要: 動作フロー

### ステップ 1: モデルを選ぶ

**モデル ID を記憶で書かない**。必ず最新の一覧で確認してから使う:

```bash
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs models --latest 3                 # 各社の新しい順 3 件
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs models --provider google --latest 5
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs models --tag vision --latest 2     # 画像入力できるもの
```

ユーザーが「GPT に」「Gemini に」とプロバイダだけ指定した場合は、そのプロバイダの最新フラッグシップ（`fast` や `lite` ではない、新しいもの）を選ぶ。

### ステップ 2: 高額になる時だけ事前に確認する

通常の質問は 1 回あたり $0.01 未満なので、確認せずに実行してよい。次のどれかに当たる時だけ、モデル・概算・理由を示してユーザーに確認する:

- 出力単価が $20 / 1M tokens を超えるモデル（例: `*-astra`, `*-fast` 系）
- `--reasoning high` / `xhigh` で大きな入力（数万トークン超）を送る
- `--web` の指定（検索結果がトークンとして加算され、1 回 $0.02〜0.05 ほど）
- `compare` で 4 モデル以上を指定する

### ステップ 3: 実行する

```bash
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs ask "質問" --model <id>
```

- reasoning が重いモデルは数分かかることがある。Bash ツールの `timeout` を `600000` にして呼ぶ（CLI 側の既定タイムアウトは 540 秒なので、Bash に強制終了される前に CLI がエラーを返す）
- 9 分を超えそうな処理（`xhigh` で巨大な入力など）は `--timeout 1800 --out <path>` を付け、Bash の `run_in_background: true` で実行して完了通知を待つ
- 回答が長くなりそうなら（レビュー・調査など）`--out ./output/<name>.md` を付ける。標準出力にはサマリーだけが出るので、Claude Code のコンテキストを圧迫しない。あとで必要な部分だけ Read する

### ステップ 4: 結果を伝える

- 他のモデルの回答は **要約で歪めず**、どのモデルの意見かを明示して伝える（`## <model-id>` 見出しがそのまま使える）
- Claude 自身の見解を添える時は、他モデルの回答と区別して書く（例:「GPT の指摘のうち 2 点目は、コードを見る限り該当しません」）
- フッターのコスト（`$0.000044` など）は、ユーザーが料金を気にしている時だけ伝えればよい

## モデル選定の目安（2026-10 時点）

あくまで目安。ID は変わるので、必ずステップ 1 で確認すること。価格は input / output の $/1M tokens。

| 用途 | 候補 |
|---|---|
| OpenAI のフラッグシップ | `openai/gpt-6.1-sol`（$2 / $10） |
| OpenAI の最上位（高額） | `openai/gpt-6-astra`（$10 / $50） |
| 安い・速い・大量 | `openai/gpt-6-luna`（$0.1 / $0.5）, `deepseek/deepseek-v4.1-flash`, `google/gemini-3.5-flash-lite` |
| Google（長文脈・動画入力） | `google/gemini-3.8-flash`, `google/gemini-3.1-pro-preview` |
| xAI | `spacexai/grok-4.7`（xAI のプレフィクスは `spacexai/`） |
| 中国系オープンモデル | `moonshotai/kimi-k3`, `alibaba/qwen3.8-max-prime`, `zai/glm-5.3` |
| Web 検索込みの回答 | `perplexity/sonar`（検索ネイティブ）, または OpenAI 系 + `--web` |
| Claude の別バージョン | `anthropic/claude-sonnet-5.5` など（Claude 同士の比較をしたい時） |

## コマンドリファレンス

### models — 言語モデル一覧

```bash
node scripts/llm.mjs models [--provider <p>] [--tag <t>] [--latest <N>] [--json]
```

| フラグ | 説明 |
|---|---|
| `--provider` | `openai` / `google` / `spacexai` / `anthropic` / `deepseek` など |
| `--tag` | `vision` / `reasoning` / `web-search` / `file-input` / `tool-use` / `video-input` など |
| `--latest <N>` | 各プロバイダの新しい順 N 件に絞る |
| `--json` | 生 JSON（`context_window`, `pricing`, `modalities` など全フィールド） |

### ask — 1 モデルに質問

```bash
node scripts/llm.mjs ask "<prompt>" --model <id> [options]
```

### compare — 複数モデルに同じ質問を並列で投げる

```bash
node scripts/llm.mjs compare "<prompt>" --models <id>,<id>[,...] [options]
```

一部のモデルが失敗しても、残りのモデルの回答は出力する（全モデルが失敗した時だけ終了コード 1）。

### ask / compare 共通オプション

| フラグ | 既定 | 説明 |
|---|---|---|
| `--system <text>` | なし | システム指示（AI SDK v7 の `instructions`） |
| `--file <path>` | なし | 添付（繰り返し指定可）。png/jpg/gif/webp/pdf/mp4/webm/mov はバイナリ（動画は `video-input` タグのモデル、例: Gemini を使う）、それ以外はテキストとして埋め込む。1 ファイル 20MB まで。秘密情報らしいファイル（`.env*`、`*.pem`、`*.key`、`id_rsa` など、`credentials/` や `.ssh/` 配下）は拒否する |
| `--stdin` | off | 標準入力を添付する（`git diff \| ... --stdin`） |
| `--reasoning <level>` | プロバイダ既定 | `none` / `minimal` / `low` / `medium` / `high` / `xhigh` |
| `--max-tokens <n>` | プロバイダ既定 | 最大出力トークン |
| `--temperature <n>` | プロバイダ既定 | 温度 |
| `--web` | off | Gateway の Perplexity 検索ツールを有効化。今日の日付をシステム指示に自動で追記する |
| `--timeout <sec>` | 540 | 全体のタイムアウト |
| `--out <path>` | なし | 回答をファイルに保存し、標準出力はサマリーだけにする |
| `--json` | off | JSON で出力（`ok`, `text`, トークン数, `costUsd`, `provider`, `generationIds`）。`ask` はオブジェクト、`compare` は配列 |

### credits — AI Gateway の残高

```bash
node scripts/llm.mjs credits
```

## 使用例

```bash
# コードレビューのセカンドオピニオン（差分を stdin で渡し、結果はファイルへ）
git diff main...HEAD | node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs ask "この差分のバグ・設計上の懸念を重要度順に挙げて" \
  --model openai/gpt-6.1-sol --reasoning high --stdin --out ./output/review-gpt.md

# 設計案を 3 社で比較
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs compare "この設計の弱点を 3 つ挙げて" --file docs/design.md \
  --models openai/gpt-6.1-sol,google/gemini-3.8-flash,spacexai/grok-4.7 --out ./output/compare.md

# スクリーンショットを Gemini に読ませる
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs ask "この画面の UI 上の問題点を挙げて" --model google/gemini-3.8-flash --file ./screen.png

# 最新情報を Web 検索込みで
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs ask "Next.js の最新メジャーバージョンの主な変更点" --model perplexity/sonar
```

## ai-image-gen との連携

**画像の生成は、このスキルではなく ai-image-gen（`~/.claude/skills/ai-image-gen/scripts/gen.mjs`）で行う**。このスキルは次の 2 つの形で組み合わせる。

### 1. 他のモデルに画像プロンプトを書かせて ai-image-gen で生成する

```bash
PROMPT=$(node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs ask \
  "引越しシーズンのキャンペーンバナー用の画像生成プロンプトを英語で 1 段落だけ出力。説明文は不要" \
  --model openai/gpt-6.1-sol --json | jq -er 'select(.ok) | .text') || { echo "✗ プロンプト生成に失敗" >&2; exit 1; }

node ~/.claude/skills/ai-image-gen/scripts/gen.mjs generate "$PROMPT" \
  --model openai/gpt-image-2 --aspect 16:9 --out ./output/
```

### 2. 生成した画像を別プロバイダの vision モデルにレビューさせる

```bash
node ~/.claude/skills/ai-gateway-llm/scripts/llm.mjs compare \
  "この画像の文字化け・破綻・意図とのズレを指摘して。意図: <元のプロンプト>" \
  --file ./output/img-20261003-120000-1.png \
  --models openai/gpt-6.1-sol,google/gemini-3.8-flash
```

生成したモデルとは別の目でチェックできるので、図解の矢印の向きや日本語の崩れなど、見落としを減らせる。

## 注意事項

- **外部プロバイダへ送るデータに注意する**。顧客の個人情報、`.env` や認証情報、社外秘の資料は `--file` / `--stdin` で送らない。ディレクトリを丸ごと渡さず、必要なファイルだけを指定する
- `--web` は検索結果がトークンとして加算されるため、通常の 10〜100 倍のコストになる
- Gemini 系に `--web` を付けると、stderr に `thoughtSignature` の警告が出ることがある（gateway 内部の処理で、結果には影響しない）。Web 検索には OpenAI 系か `perplexity/sonar` の方が回答の質が安定する
- 残高が少ない時は `credits` で確認し、ユーザーに伝える

## トラブルシューティング

| 症状 | 対処 |
|---|---|
| `AI_GATEWAY_API_KEY が見つかりません` | セットアップ節の 3 か所のどれかにキーを置く |
| `Model '...' not found` | `models` で現行 ID を確認する（プレフィクスの変更例: xAI → `spacexai/`） |
| `余分な引数があります` | プロンプト全体を引用符で囲む |
| `秘密情報の可能性があるため…` | 意図どおりの拒否。必要な部分だけを別ファイルに抜き出し、秘密値を伏せてから渡す |
| `Cannot find package 'ai'` | `cd ~/.claude/skills/ai-gateway-llm && npm install` |
| タイムアウト | `--reasoning low` に下げるか、ステップ 3 の `run_in_background` + `--timeout` + `--out` で実行する |
| 401 / 403 | キーの失効や権限を確認する。`credits` が通るかどうかで切り分けられる |
| 402 / 残高不足 | Vercel の AI Gateway 画面でクレジットを追加する |

## 開発

```bash
cd ~/.claude/skills/ai-gateway-llm
npm test           # node:test による純粋関数のユニットテスト
npm run typecheck  # tsc --checkJs で AI SDK の型と照合
```

ファイル構成: `scripts/llm.mjs`（CLI 本体）、`scripts/lib/{args,env,content,format}.mjs`（純粋関数）、`scripts/test/*.test.mjs`
