#!/usr/bin/env python3
"""スキル・サブエージェント・コマンドの使用回数（直近 N 日の会話記録）と、毎回読み込まれる量を測る。読み取りのみ。

使い方: python3 -I scripts/analyze_usage.py [日数=90] > out/usage.json
"""
import json
import re
import sys
import time
from collections import Counter
from pathlib import Path

HOME = Path.home()
CLAUDE = HOME / ".claude"
DAYS = int(sys.argv[1]) if len(sys.argv) > 1 else 90

SKILL_RE = re.compile(r'"name":"Skill"[^{}]*?"input":\{[^{}]*?"skill":"([^"]+)"')
AGENT_RE = re.compile(r'"name":"(?:Agent|Task)"[^{}]*?"input":\{[^{}]*?"subagent_type":"([^"]+)"')
COMMAND_RE = re.compile(r"<command-name>/?([^<\s]+)</command-name>")


def scan_usage(days: int) -> dict:
    since = time.time() - days * 86400
    skills, agents, commands = Counter(), Counter(), Counter()
    files = 0
    for path in (CLAUDE / "projects").rglob("*.jsonl"):  # サブエージェントの会話記録も含める
        if path.stat().st_mtime < since:
            continue
        files += 1
        with path.open(encoding="utf-8", errors="replace") as f:
            for line in f:
                if '"Skill"' in line:
                    skills.update(SKILL_RE.findall(line))
                if "subagent_type" in line:
                    agents.update(AGENT_RE.findall(line))
                if "<command-name>" in line:
                    commands.update(COMMAND_RE.findall(line))
    return {"files": files, "skills": skills, "agents": agents, "commands": commands}


def description(path: Path) -> str:
    text = path.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"^description:\s*(.*(?:\n[ \t]+.*)*)", text, re.M)
    return re.sub(r"\s+", " ", m.group(1)).strip(" >|'\"") if m else ""


def ecc_names() -> dict:
    """everything-claude-code プラグインの中身の名前（出所の判定用）。"""
    path = CLAUDE / "plugins" / "installed_plugins.json"
    data = json.loads(path.read_text()) if path.exists() else {"plugins": {}}
    installs = data["plugins"].get("everything-claude-code@everything-claude-code", [])
    if not installs:
        return {"skills": set(), "agents": set(), "commands": set()}
    root = Path(max(installs, key=lambda i: i.get("lastUpdated", ""))["installPath"])
    return {
        "skills": {p.parent.name for p in root.glob("skills/*/SKILL.md")},
        "agents": {p.stem for p in root.glob("agents/*.md")},
        "commands": {p.stem for p in root.glob("commands/*.md")},
    }


def inventory() -> dict:
    skills = {}
    for p in (CLAUDE / "skills").glob("*/SKILL.md"):
        skills[p.parent.name] = {"desc_chars": len(description(p)), "body_lines": len(p.read_text(errors="replace").splitlines()), "link": p.parent.is_symlink()}
    agents = {p.stem: {"desc_chars": len(description(p)), "body_lines": len(p.read_text(errors="replace").splitlines())} for p in (CLAUDE / "agents").glob("*.md")}
    commands = {}
    for p in (CLAUDE / "commands").rglob("*.md"):
        name = str(p.relative_to(CLAUDE / "commands").with_suffix("")).replace("/", ":")
        commands[name] = {"desc_chars": len(description(p)), "body_lines": len(p.read_text(errors="replace").splitlines())}
    always_rules = {}
    for p in (CLAUDE / "rules").rglob("*.md"):
        head = p.read_text(errors="replace")[:400]
        if not re.search(r"^paths:", head, re.M):
            always_rules[str(p.relative_to(CLAUDE / "rules"))] = len(p.read_text(errors="replace"))
    return {"skills": skills, "agents": agents, "commands": commands, "always_rules": always_rules}


def main() -> None:
    usage = scan_usage(DAYS)
    inv = inventory()
    ecc = ecc_names()
    result = {"days": DAYS, "files_scanned": usage["files"], "always_rules_chars": inv["always_rules"]}
    for kind in ("skills", "agents", "commands"):
        rows = []
        for name, meta in sorted(inv[kind].items()):
            uses = usage[kind].get(name, 0)
            rows.append({"name": name, "uses": uses, "origin": "ECC" if name.split(":")[-1] in ecc[kind] else "その他", **meta})
        result[kind] = rows
        known = set(inv[kind])
        result[f"{kind}_used_elsewhere"] = dict(Counter({k: v for k, v in usage[kind].items() if k not in known}).most_common(40))
    json.dump(result, sys.stdout, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
