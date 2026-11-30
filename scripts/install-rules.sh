#!/usr/bin/env bash
# rules/ を ~/.claude/rules（既定。全プロジェクトに効く）か、今いるフォルダの .claude/rules（--project）に入れる。
# 既定は予定を出すだけ。--yes を付けたときだけ入れる。入れる先に rules があれば、消さずに rules.bak-<日時> へ退避してから入れ替える。
# 使い方: bash scripts/install-rules.sh [--project] [--yes]
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TARGET="${HOME}/.claude/rules"
YES=0
for arg in "$@"; do
  case "${arg}" in
    --project) TARGET="$(pwd)/.claude/rules" ;;
    --yes) YES=1 ;;
    *) echo "わからない指定です: ${arg}（使えるのは --project と --yes）" >&2; exit 2 ;;
  esac
done

echo "入れる先: ${TARGET}"
(cd "${ROOT}/rules" && find . -name '*.md' | sort | sed 's#^\./#  #')
[ -d "${TARGET}" ] && echo "入れる先に rules があるので、${TARGET}.bak-<日時> に退避します（消しません）"
if [ "${YES}" != 1 ]; then
  echo "（まだ何もしていません。入れるなら --yes を付けて実行し直す）"
  exit 0
fi

if [ -d "${TARGET}" ]; then
  mv "${TARGET}" "${TARGET}.bak-$(date +%Y%m%d-%H%M%S)"
fi
mkdir -p "${TARGET}"
cp -R "${ROOT}/rules/." "${TARGET}/"
echo "入れました。新しいセッションから効きます"
