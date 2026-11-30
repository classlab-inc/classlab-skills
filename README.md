# classlab-skills

Claude Code と Codex で使える、スキル・rules・インストーラ・設定整理の道具のセットです（株式会社ClassLab.）。

| フォルダ | 中身 |
|---|---|
| `skills/` | スキル 4 個（下の表） |
| `rules/` | Claude Code の rules。常に読まれる 7 本（約 2,800 字）と、対象のファイルを触ったときだけ読まれる 5 本（[説明](docs/rules.md)） |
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

## API キー

`ai-image-gen`・`ai-image-gen-pro`・`ai-gateway-llm` は、Vercel AI Gateway の API キー（`AI_GATEWAY_API_KEY`）を使います。先に用意しなくてかまいません。要るときに、環境変数 → スキルのフォルダの `.env` → 保存済み（macOS はキーチェーン、それ以外は `~/.config/classlab-skills/keys.env`）の順に探し、どこにも無ければ OS のダイアログ（入力は伏せ字）で受け取って保存し、次回から使います。キーはチャットでは受け取りません。詳しくは [docs/keys-and-codex.md](docs/keys-and-codex.md)。

## ライセンス

[MIT](LICENSE)。rules は everything-claude-code（MIT）を元にし、エージェント 10 個と `/plan` は everything-claude-code のものを同梱しています（[NOTICE](NOTICE.md)）。
