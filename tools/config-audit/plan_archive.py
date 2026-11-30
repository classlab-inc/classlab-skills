#!/usr/bin/env python3
"""out/usage.json から退避するリストを決め、残すものが退避するものを参照していないか調べる。読み取りのみ。

退避の対象:
- everything-claude-code（ECC）由来で、集計した期間に使っていないスキル・エージェント・コマンド
- --prefix <種類>:<名前の頭> で指定した、使っていないもの（例: --prefix skills:old- --prefix commands:legacy:）
出力: out/archive-plan.json（退避リスト）と、参照の見つかった箇所の一覧（標準出力）
使い方: python3 -I plan_archive.py [--prefix skills:xxx-] ...
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLAUDE = Path.home() / ".claude"


def parse_prefixes(argv: list) -> dict:
    """--prefix skills:old- のような指定を {種類: [名前の頭, ...]} にする。"""
    prefixes = {"skills": [], "agents": [], "commands": []}
    for i, arg in enumerate(argv):
        if arg == "--prefix" and i + 1 < len(argv):
            kind, _, head = argv[i + 1].partition(":")
            if kind not in prefixes or not head:
                sys.exit(f"--prefix は skills:/agents:/commands: のどれかで始めてください: {argv[i + 1]}")
            prefixes[kind].append(head)
    return prefixes


def decide(usage: dict, prefixes: dict) -> dict:
    archive = {"skills": [], "agents": [], "commands": []}
    for kind in archive:
        for row in usage[kind]:
            if row["uses"] > 0:
                continue
            name = row["name"]
            if row["origin"] == "ECC" or any(name.startswith(h) for h in prefixes[kind]):
                archive[kind].append(name)
    return archive


def kept_files(usage: dict, archive: dict) -> list:
    files = []
    for row in usage["skills"]:
        if row["name"] not in archive["skills"]:
            files.append(CLAUDE / "skills" / row["name"] / "SKILL.md")
    for row in usage["agents"]:
        if row["name"] not in archive["agents"]:
            files.append(CLAUDE / "agents" / f"{row['name']}.md")
    for row in usage["commands"]:
        if row["name"] not in archive["commands"]:
            files.append(CLAUDE / "commands" / (row["name"].replace(":", "/") + ".md"))
    return [f for f in files if f.exists()]


def find_refs(files: list, archive: dict) -> list:
    """名前の参照らしい書き方（`name`・/name・subagent_type・skill: name・**name**）だけを拾う。"""
    hits = []
    for kind, names in archive.items():
        for name in names:
            short = name.split(":")[-1]
            pattern = re.compile(
                rf"(`/?{re.escape(short)}`|(?<![\w/-])/{re.escape(name)}\b|subagent_type[\"']?\s*[:=]\s*[\"']{re.escape(short)}"
                rf"|skill:\s*`?{re.escape(short)}\b|\*\*{re.escape(short)}\*\*)"
            )
            for f in files:
                text = f.read_text(encoding="utf-8", errors="replace")
                if pattern.search(text):
                    hits.append((kind, name, str(f).replace(str(Path.home()), "~")))
    return hits


def main() -> None:
    usage = json.loads((ROOT / "out" / "usage.json").read_text())
    archive = decide(usage, parse_prefixes(sys.argv[1:]))
    (ROOT / "out" / "archive-plan.json").write_text(json.dumps(archive, ensure_ascii=False, indent=1))
    print({k: len(v) for k, v in archive.items()})
    hits = find_refs(kept_files(usage, archive), archive)
    print(f"残すものからの参照: {len(hits)} 件")
    for kind, name, where in hits:
        print(f"  {kind:8} {name:28} <- {where}")


if __name__ == "__main__":
    main()
