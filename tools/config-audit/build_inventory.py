#!/usr/bin/env python3
"""ユーザーディレクトリ（~/.claude・~/.agents・~/.codex）のコンテキスト・ルール・スキル等を棚卸しして Markdown にする。

読み取りのみ。秘密の値（環境変数の値・トークン・MCP の env）は読まない・書かない。
使い方: python3 -I scripts/build_inventory.py > inventory.md
"""
import datetime
import json
import os
import re
from pathlib import Path

HOME = Path.home()
CLAUDE = HOME / ".claude"
AGENTS = HOME / ".agents"
CODEX = HOME / ".codex"
DESC_MAX = 110


def tilde(path: "Path | str") -> str:
    return str(path).replace(str(HOME), "~")


def cell(text: str) -> str:
    """表のセルに入れられる 1 行にする。"""
    text = re.sub(r"\s+", " ", text or "").strip().replace("|", "\\|")
    return text if len(text) <= DESC_MAX else text[: DESC_MAX - 1] + "…"


def frontmatter(path: Path) -> dict:
    """YAML frontmatter の name / description / model などを素朴に読む（折り返し・ブロック記法に対応）。"""
    try:
        lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return {}
    if not lines or lines[0].strip() != "---":
        return {}
    meta, key = {}, None
    for line in lines[1:]:
        if line.strip() == "---":
            break
        m = re.match(r"^([A-Za-z_-]+):\s*(.*)$", line)
        if m and not line.startswith((" ", "\t")):
            key, value = m.group(1), m.group(2).strip()
            meta[key] = "" if value in (">", "|", ">-", "|-") else value.strip("'\"")
        elif key and line.startswith((" ", "\t")):
            meta[key] = (meta[key] + " " + line.strip()).strip()
    return meta


def first_heading(path: Path) -> str:
    try:
        for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
            if line.startswith("# "):
                return line[2:].strip()
    except OSError:
        pass
    return ""


def skill_rows(base: Path) -> list:
    rows = []
    for entry in sorted(base.iterdir(), key=lambda p: p.name.lower()):
        if entry.name.startswith("."):
            continue
        skill_md = entry / "SKILL.md"
        if not skill_md.exists():
            continue
        meta = frontmatter(skill_md)
        kind = "リンク" if entry.is_symlink() else "実体"
        if entry.name.endswith(".disabled"):
            kind += "・無効"
        rows.append((meta.get("name") or entry.name, kind, meta.get("description", "")))
    return rows


def section_overview(counts: dict) -> list:
    out = ["## 1. 概要", "", "| 種類 | 場所 | 件数 |", "|---|---|--:|"]
    out += [f"| {k} | `{place}` | {n} |" for k, (place, n) in counts.items()]
    return out + [""]


def first_line(path: Path) -> str:
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        if line.strip() and line.strip() != "---":
            return line.lstrip("# ").strip()
    return ""


def section_context() -> list:
    out = ["## 2. コンテキスト（指示ファイルとメモリ）", ""]
    out += ["### 2.1 指示ファイル", "", "| ファイル | 自動で読まれるか | 見出し・1 行目 | 行数 |", "|---|---|---|--:|"]
    loaded = {"CLAUDE.md": "読まれる（全セッション）"}
    for name in ["CLAUDE.md", "AGENTS.md", "README.md", "PLUGIN_SCHEMA_NOTES.md"]:
        p = CLAUDE / name
        if p.exists():
            n = len(p.read_text(encoding="utf-8", errors="replace").splitlines())
            out.append(f"| `~/.claude/{name}` | {loaded.get(name, '読まれない（参照用）')} | {cell(first_line(p))} | {n} |")
        else:
            out.append(f"| `~/.claude/{name}` | （ファイルなし） | - | - |")
    out += ["", "Claude Code が自動で読むのは `CLAUDE.md` と `~/.claude/rules/`（3 章）。`AGENTS.md` などほかのファイルは自動では読まない。", ""]
    return out + section_memory()


SKIP_DIRS = {"node_modules", ".git", "Library", ".Trash", ".cache", ".npm", "Applications"}
_PATH_INDEX: dict = {}


def encode_project(path: str) -> str:
    """Claude Code が projects/ のフォルダ名にするときと同じく、英数字以外を - にする。"""
    return re.sub(r"[^A-Za-z0-9]", "-", path)


def path_index(max_depth: int = 5) -> dict:
    """ホーム配下の実在フォルダを、projects/ のフォルダ名 → 実パスで引けるようにする。"""
    if _PATH_INDEX:
        return _PATH_INDEX
    root_depth = str(HOME).count(os.sep)
    for current, dirs, _ in os.walk(HOME):
        depth = current.count(os.sep) - root_depth
        _PATH_INDEX.setdefault(encode_project(current), current)
        dirs[:] = [] if depth >= max_depth else [
            d for d in dirs if d not in SKIP_DIRS and (depth == 0 or not d.startswith("."))
        ]
    return _PATH_INDEX


def project_label(project_dir: Path) -> str:
    """フォルダ名は日本語が潰れるので、会話記録（jsonl）の cwd か、実在フォルダとの突き合わせで本当のパスを取る。"""
    for jsonl in sorted(project_dir.glob("*.jsonl"))[:5]:
        try:
            with jsonl.open(encoding="utf-8", errors="replace") as f:
                for _, line in zip(range(50), f):
                    m = re.search(r'"cwd":"([^"]+)"', line)
                    if m:
                        return tilde(m.group(1))
        except OSError:
            continue
    found = path_index().get(project_dir.name)
    return tilde(found) if found else f"{project_dir.name}（フォルダは見つからず）"


def section_memory() -> list:
    out = ["### 2.2 メモリ（プロジェクトごとの自動メモリ）", "", "| プロジェクト | メモリ数 | user | feedback | project | reference |", "|---|--:|--:|--:|--:|--:|"]
    total = 0
    for mem_dir in sorted((CLAUDE / "projects").glob("*/memory")):
        files = [p for p in mem_dir.glob("*.md") if p.name != "MEMORY.md"]
        if not files:
            continue
        types = {"user": 0, "feedback": 0, "project": 0, "reference": 0}
        for f in files:
            t = frontmatter(f).get("type", "")
            if not t:
                m = re.search(r"^\s+type:\s*(\w+)", f.read_text(encoding="utf-8", errors="replace"), re.M)
                t = m.group(1) if m else ""
            if t in types:
                types[t] += 1
        total += len(files)
        out.append(f"| `{cell(project_label(mem_dir.parent))}` | {len(files)} | " + " | ".join(str(v) for v in types.values()) + " |")
    out += ["", f"合計 {total} 件。各プロジェクトのメモリは、そのフォルダで Claude Code を起動したときにだけ読まれる。", ""]
    out += section_memory_titles()
    return out


def section_memory_titles() -> list:
    # 実行したフォルダのプロジェクトのメモリの索引（MEMORY.md）を載せる
    index = CLAUDE / "projects" / encode_project(os.getcwd()) / "memory" / "MEMORY.md"
    if not index.exists():
        return []
    titles = re.findall(r"^- \[([^\]]+)\]", index.read_text(encoding="utf-8"), re.M)
    out = [f"#### このフォルダ（{tilde(os.getcwd())}）のメモリの見出し（{len(titles)} 件）", ""]
    out += ["<details><summary>開く</summary>", ""] + [f"- {cell(t)}" for t in titles] + ["", "</details>", ""]
    return out


def section_rules() -> list:
    base = CLAUDE / "rules"
    files = sorted(base.rglob("*.md"))
    scoped = [f for f in files if frontmatter(f).get("paths")]
    out = ["## 3. ルール（`~/.claude/rules/`）", ""]
    out += [f"{len(files)} ファイル。共通（common）と言語・分野別のフォルダに分かれる。"]
    out += [f"`paths:` の無い {len(files) - len(scoped)} ファイルは全セッションで読まれ、`paths:` のある {len(scoped)} ファイルは対象のファイルを読み書きしたときだけ読まれる。", ""]
    out += ["| ファイル | 読まれる条件 | 見出し | 行数 |", "|---|---|---|--:|"]
    for f in files:
        n = len(f.read_text(encoding="utf-8", errors="replace").splitlines())
        paths = frontmatter(f).get("paths", "")
        cond = ", ".join(p.strip(" '\"") for p in paths.split("- ") if p.strip(" '\"")) if paths else "常に"
        out.append(f"| `{f.relative_to(base)}` | {cell(cond)} | {cell(first_heading(f))} | {n} |")
    return out + [""]


def table_skills(title: str, rows: list) -> list:
    out = [title, "", "| スキル | 種別 | 説明 |", "|---|---|---|"]
    out += [f"| `{cell(n)}` | {k} | {cell(d)} |" for n, k, d in rows]
    return out + [""]


def section_skills(claude_rows: list, agents_rows: list) -> list:
    out = ["## 4. スキル", ""]
    out += [f"- `~/.claude/skills/`: {len(claude_rows)} 個（Claude Code 用）", f"- `~/.agents/skills/`: {len(agents_rows)} 個（Codex など他のエージェントと共有）"]
    shared = {n for n, _, _ in claude_rows} & {n for n, _, _ in agents_rows}
    out += [f"- 両方にある名前: {len(shared)} 個", ""]
    out += table_skills("### 4.1 `~/.claude/skills/`", claude_rows)
    only_agents = [r for r in agents_rows if r[0] not in shared]
    out += table_skills(f"### 4.2 `~/.agents/skills/` だけにあるもの（{len(only_agents)} 個）", only_agents)
    return out


def section_agents_commands() -> list:
    out = ["## 5. サブエージェント（`~/.claude/agents/`）", "", "| エージェント | モデル | 説明 |", "|---|---|---|"]
    for f in sorted((CLAUDE / "agents").glob("*.md")):
        m = frontmatter(f)
        out.append(f"| `{m.get('name') or f.stem}` | {m.get('model', '-')} | {cell(m.get('description', ''))} |")
    out += ["", "## 6. スラッシュコマンド（`~/.claude/commands/`）", "", "| コマンド | 説明 |", "|---|---|"]
    base = CLAUDE / "commands"
    for f in sorted(base.rglob("*.md")):
        rel = f.relative_to(base).with_suffix("")
        name = "/" + str(rel).replace(os.sep, ":")
        desc = frontmatter(f).get("description") or first_heading(f)
        out.append(f"| `{name}` | {cell(desc)} |")
    return out + [""]


def section_plugins(settings: dict) -> list:
    enabled = settings.get("enabledPlugins") or {}
    data = json.loads((CLAUDE / "plugins" / "installed_plugins.json").read_text())
    out = ["## 7. プラグイン", ""]
    out += ["入れた範囲は user（全プロジェクト）・project（そのリポジトリの共有設定）・local（そのリポジトリの自分だけの設定）。数字はその範囲で入れている数。中身の数は最後に更新した版のもの。", ""]
    out += ["| プラグイン | 入れた範囲 | ユーザー設定での有効化 | スキル | コマンド | エージェント |", "|---|---|---|--:|--:|--:|"]
    for key, installs in sorted(data.get("plugins", {}).items()):
        scopes = {}
        for inst in installs:
            scopes[inst.get("scope", "?")] = scopes.get(inst.get("scope", "?"), 0) + 1
        latest = max(installs, key=lambda i: i.get("lastUpdated", ""))
        path = Path(latest.get("installPath", ""))
        counts = [len(list(path.glob(g))) if path.exists() else 0 for g in ("skills/*/SKILL.md", "commands/*.md", "agents/*.md")]
        scope_text = ", ".join(f"{s}×{n}" if n > 1 else s for s, n in sorted(scopes.items()))
        state = {True: "有効", False: "無効"}.get(enabled.get(key), "記載なし")
        out.append(f"| `{key}` | {scope_text} | {state} | " + " | ".join(map(str, counts)) + " |")
    return out + [""]


def hook_scripts(command: str) -> str:
    names = re.findall(r"[\w./~-]+\.(?:sh|js|mjs|cjs|py|ts)\b", command)
    return ", ".join(sorted({Path(n).name for n in names})) or cell(command)[:60]


def section_settings(settings: dict) -> list:
    out = ["## 8. 設定（`~/.claude/settings.json`）", ""]
    out += [f"- モデル: `{settings.get('model', '-')}`、言語: {settings.get('language', '-')}、effort: {settings.get('effortLevel', '-')}"]
    perm = settings.get("permissions") or {}
    out += [f"- 権限: 既定モード `{perm.get('defaultMode', '-')}`、allow {len(perm.get('allow', []))} 件、deny {len(perm.get('deny', []))} 件"]
    out += [f"- 環境変数: {len(settings.get('env') or {})} 個（トークン類を含むため名前・値とも省略）"]
    sl = settings.get("statusLine") or {}
    out += [f"- ステータスライン: {sl.get('type', 'なし')}（{hook_scripts(str(sl.get('command', '')))}）", ""]
    out += ["### 8.1 hooks", "", "| イベント | 件数 | 呼び出すスクリプト |", "|---|--:|---|"]
    for event, groups in (settings.get("hooks") or {}).items():
        cmds = [h.get("command", "") for g in groups for h in g.get("hooks", [])]
        out.append(f"| {event} | {len(cmds)} | {cell('; '.join(hook_scripts(c) for c in cmds))} |")
    return out + [""]


def section_mcp_mods() -> list:
    out = ["## 9. MCP サーバー（名前と接続方式だけ）", "", "| 定義場所 | 効く範囲 | サーバー |", "|---|---|---|"]
    try:
        cj = json.loads((HOME / ".claude.json").read_text())
    except (OSError, ValueError):
        cj = {}
    servers = ", ".join(f"{n}（{v.get('type', 'stdio')}）" for n, v in (cj.get("mcpServers") or {}).items())
    out.append(f"| `~/.claude.json` の mcpServers | 全プロジェクト | {servers} |")
    for project, conf in sorted((cj.get("projects") or {}).items()):
        names = sorted((conf.get("mcpServers") or {}).keys())
        if names:
            out.append(f"| `~/.claude.json` の projects | `{cell(tilde(project))}` だけ | {', '.join(names)} |")
    try:
        mj = json.loads((CLAUDE / ".mcp.json").read_text())
        out.append(f"| `~/.claude/.mcp.json` | 未確認（※） | {', '.join((mj.get('mcpServers') or {}).keys())} |")
    except (OSError, ValueError):
        pass
    out += ["", "※ `~/.claude/.mcp.json` は Claude Code が通常読む場所ではない（プラグインとして読まれている場合などに限る）。リポジトリ直下の `.mcp.json` はユーザーディレクトリの外なので載せていない。"]
    out += ["", "## 10. mods", "", "| 場所 | 中身 |", "|---|---|"]
    for name in ["dev-mods", "local-mods", "mods-archive"]:
        d = CLAUDE / name
        items = sorted(p.name for p in d.iterdir()) if d.exists() else []
        out.append(f"| `~/.claude/{name}/` | {', '.join(items) or '（空）'} |")
    return out + [""]


def section_codex() -> list:
    out = ["## 11. Codex（`~/.codex/`）", ""]
    toml = (CODEX / "config.toml").read_text(errors="replace") if (CODEX / "config.toml").exists() else ""
    model = re.search(r'^model\s*=\s*"([^"]+)"', toml, re.M)
    servers = sorted(set(re.findall(r"^\[mcp_servers\.([\w-]+)\]", toml, re.M)))
    out += [f"- モデル: `{model.group(1) if model else '-'}`", f"- MCP サーバー: {', '.join(servers) or 'なし'}"]
    for name in ["AGENTS.md", "rules", "skills", "agents"]:
        p = CODEX / name
        if p.is_dir():
            out.append(f"- `~/.codex/{name}/`: {len([x for x in p.iterdir() if not x.name.startswith('.')])} 件")
        elif p.exists():
            out.append(f"- `~/.codex/{name}`: {cell(first_heading(p))}")
    return out + [""]


def main() -> None:
    settings = json.loads((CLAUDE / "settings.json").read_text())
    claude_rows = skill_rows(CLAUDE / "skills")
    agents_rows = skill_rows(AGENTS / "skills") if (AGENTS / "skills").exists() else []
    counts = {
        "ルール": ("~/.claude/rules/", len(list((CLAUDE / "rules").rglob("*.md")))),
        "スキル（Claude Code）": ("~/.claude/skills/", len(claude_rows)),
        "スキル（共有）": ("~/.agents/skills/", len(agents_rows)),
        "サブエージェント": ("~/.claude/agents/", len(list((CLAUDE / "agents").glob("*.md")))),
        "スラッシュコマンド": ("~/.claude/commands/", len(list((CLAUDE / "commands").rglob("*.md")))),
        "メモリ": ("~/.claude/projects/*/memory/", len([p for p in (CLAUDE / "projects").glob("*/memory/*.md") if p.name != "MEMORY.md"])),
        "hooks（イベント数）": ("~/.claude/settings.json", len(settings.get("hooks") or {})),
    }
    today = datetime.date.today().isoformat()
    out = [f"# ユーザーディレクトリのコンテキスト・ルール・スキル一覧（{today}）", ""]
    out += [f"Claude Code・Codex のユーザー全体の設定（`~/.claude`・`~/.agents`・`~/.codex`）を棚卸ししたもの。{today} 時点。", ""]
    out += ["> [!NOTE]", "> 秘密の値（環境変数・トークン・MCP の認証情報）は載せていない。説明文は各ファイルの frontmatter から取り、長いものは省略した。", ""]
    out += section_overview(counts) + section_context() + section_rules()
    out += section_skills(claude_rows, agents_rows) + section_agents_commands()
    out += section_plugins(settings) + section_settings(settings) + section_mcp_mods() + section_codex()
    print("\n".join(out))


if __name__ == "__main__":
    main()
