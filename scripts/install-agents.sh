#!/usr/bin/env bash
# agents/ と commands/ を ~/.claude（既定）か、今いるフォルダの .claude（--project）に入れる。既にある同じ名前のファイルには触らない。
# 既定は予定を出すだけ。--yes を付けたときだけ入れる。プラグインとして入れた場合は、エージェントとコマンドも一緒に入るので要らない。
# 使い方: bash scripts/install-agents.sh [--project] [--yes]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE="${HOME}/.claude"
YES=0
for arg in "$@"; do
  case "${arg}" in
    --project) BASE="$(pwd)/.claude" ;;
    --yes) YES=1 ;;
    *) echo "わからない指定です: ${arg}（使えるのは --project と --yes）" >&2; exit 2 ;;
  esac
done

added=0
for kind in agents commands; do
  for src in "${ROOT}/${kind}"/*.md; do
    dst="${BASE}/${kind}/$(basename "${src}")"
    if [ -e "${dst}" ]; then
      echo "そのまま（既にある）: ${dst}"
      continue
    fi
    echo "入れる: ${dst}"
    added=$((added + 1))
    if [ "${YES}" = 1 ]; then
      mkdir -p "$(dirname "${dst}")"
      cp "${src}" "${dst}"
    fi
  done
done

if [ "${YES}" != 1 ]; then
  echo "（まだ何もしていません。${added} 個を入れるなら --yes を付けて実行し直す）"
else
  echo "${added} 個を入れました。新しいセッションから使えます"
fi
