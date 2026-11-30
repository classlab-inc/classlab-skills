#!/usr/bin/env python3
"""置き換え表（JSON: {スキル名: 新しい説明文}）で、~/.claude/skills/<name>/SKILL.md の frontmatter の description を置き換える。

リンク先（~/.agents/skills など）も含めて、元のファイルを ~/.claude/_archive/<年-月>/descriptions-original/ に保存してから書き換える。
既定は予定を出すだけ。--apply で書き換える。
使い方: python3 -I shorten_descriptions.py descriptions-short.json [--apply]（表の見本は descriptions-short.example.json）
"""
import datetime
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLAUDE = Path.home() / ".claude"
BACKUP = CLAUDE / "_archive" / datetime.date.today().strftime("%Y-%m") / "descriptions-original"


def replace_description(text: str, new: str) -> str:
    lines = text.split("\n")
    if not lines or lines[0].strip() != "---":
        raise ValueError("frontmatter がない")
    end = next(i for i in range(1, len(lines)) if lines[i].strip() == "---")
    start = next(i for i in range(1, end) if lines[i].startswith("description:"))
    stop = start + 1
    while stop < end and (lines[stop].startswith((" ", "\t")) or not lines[stop].strip()):
        stop += 1
    # JSON の文字列は YAML のダブルクォート文字列としてそのまま読める
    return "\n".join(lines[:start] + [f"description: {json.dumps(new, ensure_ascii=False)}"] + lines[stop:])


def main() -> None:
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    if not args:
        sys.exit("使い方: python3 -I shorten_descriptions.py <置き換え表.json> [--apply]")
    mapping = json.loads(Path(args[0]).read_text())
    apply = "--apply" in sys.argv
    BACKUP.mkdir(parents=True, exist_ok=True)
    for name, new in mapping.items():
        path = (CLAUDE / "skills" / name / "SKILL.md").resolve()
        text = path.read_text(encoding="utf-8")
        updated = replace_description(text, new)
        print(f"{name:28} {len(new):4d} 字  {str(path).replace(str(Path.home()), '~')}")
        if not apply:
            continue
        backup = BACKUP / f"{name}.SKILL.md"
        if not backup.exists():
            shutil.copy2(path, backup)
        path.write_text(updated, encoding="utf-8")
    print("書き換えました" if apply else "（何も書き換えていません。書き換えるなら --apply）")


if __name__ == "__main__":
    main()
