# classlab-skills

Claude Code と Codex で使える、スキル・rules・インストーラ・設定整理の道具のセットです（株式会社ClassLab.）。

| フォルダ | 中身 |
|---|---|
| `skills/` | スキル 8 個（下の表） |
| `hooks/` | Slack に投稿する直前に文面を点検する hook（プラグインで入れると有効。[説明](#slack-投稿前の点検hook)） |
| `rules/` | Claude Code の rules。常に読まれる 8 本（約 3,100 字）と、対象のファイルを触ったときだけ読まれる 5 本（[説明](docs/rules.md)） |
| `agents/`・`commands/` | rules が使うレビュー用などのエージェント 10 個と `/plan`（everything-claude-code 由来、MIT） |
| `install.sh`・`scripts/` | インストーラ。スキル・他社製のスキル・rules・エージェントを入れる |
| `tools/config-audit/` | `~/.claude` の棚卸しと整理の道具。使っていないスキル・エージェント・コマンドを見つけて退避し、長い説明文を短くする（[使い方](tools/config-audit/README.md)） |

## スキル

| スキル | できること |
|---|---|
| `ai-image-gen` | 画像の生成・編集。Codex が入っていてログイン済みなら Codex の内蔵画像生成、無ければ Vercel AI Gateway で作る |
| `ai-image-gen-pro` | 複数枚の画像を入れて作る画像生成（キャラクターの作り分けなど） |
| `ai-gateway-llm` | Vercel AI Gateway 経由で、Claude 以外の LLM（GPT・Gemini・Grok など）に聞く・比べる |
| `flow-animation` | 業務のいま（As-Is）と導入後（To-Be）を、左右 2 列のスイムレーンで動く図（HTML 1 枚、mp4 も可）にする |
| `ai-slide-gen` | 営業・提案・技術資料のスライドを 1 枚ずつ画像で作り、ロゴとページ番号を重ね、文字を照合して PDF にする。テーマは pop・sunrise・tech。**画像の生成に Codex（ログイン済み）が要る** |
| `tech-explainer` | 技術や仕組み（RAG・キュー・認証など）の「動く解説動画」を作る。箱・矢印・数が動く 1920×1080 の mp4（ElevenLabs の声つき）と、操作できる HTML を出す。図の型 28 種（Git のツリー・ER 図・スイムレーン・シーケンス図など）。**Mac で作る**（字体はヒラギノ）。初めて使うときは `node scripts/doctor.mjs` で、作った人と同じ絵・同じ声になるかを確かめる |
| `video-read` | 手元の動画（mp4・mov・webm など）を Codex の GPT-6.3 Astra に見せ、概要・時系列・話している内容・画面の文字を時刻つきの Markdown にする。質問にも時刻を添えて答える。複数の動画は 1 本ずつ別の Codex で同時に読む（既定 3 本）。**Codex CLI 0.177 以降（ログイン済み）が要る。動画は OpenAI に送られる** |
| `slack-post` | AI が Slack に投稿するときの決まり（行動規範・書き方・MCP での送り方）と、書き方の案のサンプル。親投稿は 1 行のタイトル、PR は番号だけで書かずリンクにする |

## 入れ方

### まとめて入れる

```bash
git clone https://github.com/classlab-inc/classlab-skills.git
cd classlab-skills
bash install.sh          # スキルと他社製のスキルを入れ、rules とエージェントは入れる予定だけ表示する
bash install.sh --yes    # rules（既存は rules.bak-<日時> に退避）とエージェント（既にあるものは触らない）も ~/.claude に入れる
```

### 個別に入れる

```bash
# スキルだけ（Claude Code と Codex の両方で使える）
npx skills add classlab-inc/classlab-skills -g -a claude-code -a codex

# rules だけ（--project で今いるフォルダの .claude/rules に入れる）
bash scripts/install-rules.sh --yes
```

スキル・エージェント・`/plan` は、Claude Code のプラグインとしても入れられます（rules はプラグインに入れられないので、インストーラで入れます）。

```text
/plugin marketplace add classlab-inc/classlab-skills
/plugin install classlab-skills@classlab-skills
```

入れた後に要るもの:

- Node.js 18 以上
- `ai-gateway-llm` は、スキルのフォルダで一度だけ `npm install` を実行する
- `flow-animation` で mp4 を書き出すときは puppeteer と ffmpeg
- `tech-explainer` は Node.js 22 以上・Google Chrome（`/Applications`）・`npm i -g puppeteer`・ffmpeg（`brew install ffmpeg`）。声を付けるときは ElevenLabs の有料のプランの API キー（会社の共有のキーを管理者からもらう。`ELEVENLABS_API_KEY`。無ければ声を作るときにダイアログで受け取ってキーチェーンに保存する）。そろっているか・同じに出るかは `node scripts/doctor.mjs` で確かめられる
- `video-read` は Codex CLI 0.177 以降（ログイン済み）。古い版では GPT-6.3 Astra が使えないので `codex update` で上げる
- `ai-slide-gen` は Codex（ログイン済み）。画像の加工・PDF に `sharp`・`pdf-lib` を使い、Codex に同梱のものが無ければ `scripts` フォルダで `npm install sharp pdf-lib` を実行する。そろっているかは `node scripts/deck.mjs doctor` で確かめられる

## API キー

`ai-image-gen`・`ai-image-gen-pro`・`ai-gateway-llm` は、Vercel AI Gateway の API キー（`AI_GATEWAY_API_KEY`）を使います。先に用意しなくてかまいません。要るときに、環境変数 → スキルのフォルダの `.env` → 保存済み（macOS はキーチェーン、それ以外は `~/.config/classlab-skills/keys.env`）の順に探し、どこにも無ければ OS のダイアログ（入力は伏せ字）で受け取って保存し、次回から使います。キーはチャットでは受け取りません。詳しくは [docs/keys-and-codex.md](docs/keys-and-codex.md)。

## Slack 投稿前の点検（hook）

`hooks/slack-post-check.mjs` は、Slack に投稿する MCP のツール（名前に `slack` を含み、`add_message`・`send_message`・`post_message`・`reply` などで終わるもの）の直前に文面を点検します。

| 文面 | 動き |
|---|---|
| リンクになっていない PR・Issue の番号（`#2696`） | 止めて、`<URL|#2696 中身の言い換え>` に直すよう AI に返す |
| チャンネルへの 2 行以上の親投稿（スレッドの返信と DM は対象外） | 止めて、親は 1 行のタイトルにし本文をスレッドに送るよう AI に返す |
| `@channel`・`@here`・`@everyone` | 送ってよいかユーザーに確認を出す |

- プラグインで入れると有効になります（`hooks/hooks.json`）。`npx skills add` やインストーラで入れた場合は、`~/.claude/settings.json` の `hooks.PreToolUse` に `{"matcher": "mcp__.*[Ss]lack.*", "hooks": [{"type": "command", "command": "node <置いた場所>/slack-post-check.mjs"}]}` を足します。
- 入力が読めないときは何もせずに通します（hook の不具合で投稿が止まらないように）。
- Node.js 18 以上が要ります。

## ライセンス

[MIT](LICENSE)。rules は everything-claude-code（MIT）を元にし、エージェント 10 個と `/plan` は everything-claude-code のものを同梱しています（[NOTICE](NOTICE.md)）。
