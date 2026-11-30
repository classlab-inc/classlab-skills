#!/usr/bin/env bash
# 組み合わせて使うと便利な他社製のスキルを、それぞれの取得元から入れる（7 個）。残り 2 個は手で入れる手順を表示する。
# 使い方: bash scripts/install-others.sh
set -euo pipefail

add() {
  echo "▶ $2（取得元 $1）"
  # 入れる先は Claude Code と Codex に絞る（-y だけだと、検出したすべてのエージェントに入れようとして ✗ が出るため）
  npx -y skills add "$1" -g -y -a claude-code -a codex --skill "$2"
}

add vercel-labs/agent-browser agent-browser
add vercel-labs/agent-skills vercel-react-best-practices
add stablyai/orca orca-cli
add stablyai/orca orchestration
add shadcn/ui shadcn
add jimliu/baoyu-skills baoyu-youtube-transcript
add sickn33/antigravity-awesome-skills youtube-summarizer

cat <<'EOF'

手で入れるもの:
- skill-development: Claude Code で「/plugin install plugin-dev@claude-plugins-official」
- unslop: https://heydamir.design/unslop の案内に従う（作者 Damir Sokolovsky、CC BY 4.0）
EOF
