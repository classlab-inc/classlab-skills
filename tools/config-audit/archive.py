#!/usr/bin/env python3
"""out/archive-plan.json のスキル・エージェント・コマンドを ~/.claude/_archive/<年-月>/ へ移す（消さない）。

既定は予定を出すだけ。--apply で移し、元の場所と移した先を manifest.json に残す。
残したいもの（退避しないもの）は keep.json に書く（例: {"skills": ["xxx"], "agents": [], "commands": []}）。
戻すとき: python3 -I archive.py --restore [--month 2026-11]
"""
import datetime
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CLAUDE = Path.home() / ".claude"
MONTH = sys.argv[sys.argv.index("--month") + 1] if "--month" in sys.argv else datetime.date.today().strftime("%Y-%m")
ARCHIVE = CLAUDE / "_archive" / MONTH
MANIFEST = ARCHIVE / "manifest.json"


def load_keep() -> dict:
    """keep.json の名前は退避しない（plan_archive.py の参照チェックで見つかった依存などを書く）。"""
    path = ROOT / "keep.json"
    data = json.loads(path.read_text()) if path.exists() else {}
    return {kind: set(data.get(kind, [])) for kind in ("skills", "agents", "commands")}


KEEP = load_keep()


def source_path(kind: str, name: str) -> Path:
    if kind == "skills":
        return CLAUDE / "skills" / name
    if kind == "agents":
        return CLAUDE / "agents" / f"{name}.md"
    return CLAUDE / "commands" / (name.replace(":", "/") + ".md")


def planned_moves() -> list:
    plan = json.loads((ROOT / "out" / "archive-plan.json").read_text())
    moves = []
    for kind, names in plan.items():
        for name in names:
            if name in KEEP[kind]:
                continue
            src = source_path(kind, name)
            if not (src.exists() or src.is_symlink()):
                continue
            dst = ARCHIVE / src.relative_to(CLAUDE)
            moves.append({"kind": kind, "name": name, "src": str(src), "dst": str(dst)})
    return moves


def apply(moves: list) -> None:
    done = json.loads(MANIFEST.read_text()) if MANIFEST.exists() else []
    for m in moves:
        dst = Path(m["dst"])
        if dst.exists() or dst.is_symlink():
            print(f"SKIP（退避先に既にある）: {dst}", file=sys.stderr)
            continue
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(m["src"], m["dst"])  # シンボリックリンクはリンクのまま移る
        done.append(m)
        MANIFEST.write_text(json.dumps(done, ensure_ascii=False, indent=1))  # 途中で止まっても戻せるよう毎回書く
    print(f"移した: {len(moves)} 件 → {ARCHIVE}")


def restore() -> None:
    done = json.loads(MANIFEST.read_text())
    for m in reversed(done):
        src, dst = Path(m["src"]), Path(m["dst"])
        if (dst.exists() or dst.is_symlink()) and not (src.exists() or src.is_symlink()):
            src.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(dst), str(src))
    print(f"戻した: {len(done)} 件")


def main() -> None:
    if "--restore" in sys.argv:
        restore()
        return
    moves = planned_moves()
    counts = {k: sum(1 for m in moves if m["kind"] == k) for k in ("skills", "agents", "commands")}
    print("予定:", counts)
    if "--apply" in sys.argv:
        apply(moves)
    else:
        print("（何も動かしていません。移すなら --apply）")


if __name__ == "__main__":
    main()
