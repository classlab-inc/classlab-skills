#!/usr/bin/env bash
# まとめて入れる: このリポジトリのスキル（npx skills）→ 他社製のスキル → rules → エージェントと /plan。
# rules とエージェントは --yes を付けたときだけ入れる（付けなければ予定を出すだけ）。--project を付けると、今いるフォルダの .claude に入れる。
# 使い方: bash install.sh [--project] [--yes]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"

echo "== 1. スキル（このリポジトリの 4 個）"
# 入れる先は Claude Code と Codex に絞る（-y だけだと、検出したすべてのエージェントに入れようとして ✗ が出るため）
npx -y skills add classlab-inc/classlab-skills -g -y -a claude-code -a codex

echo "== 2. 他社製のスキル"
bash "${ROOT}/scripts/install-others.sh"

echo "== 3. rules"
bash "${ROOT}/scripts/install-rules.sh" "$@"

echo "== 4. エージェントと /plan"
bash "${ROOT}/scripts/install-agents.sh" "$@"
