# config-audit（~/.claude の棚卸しと整理）

`~/.claude` にあるルール・スキル・エージェント・コマンドを棚卸しし、使っていないものを退避（消さずに移動）して、毎回読み込まれる量を減らすための道具です。Python 3.9 以上、依存なし。どれも読み取りが基本で、書き換える道具は `--apply` を付けたときだけ動きます。秘密の値（環境変数・トークン）は読みません。

始める前に、丸ごとのバックアップを取っておくと安心です。

```bash
tar czf ~/claude-backup-$(date +%Y%m%d).tgz -C ~/.claude skills agents commands rules
```

## 手順

```bash
cd tools/config-audit
mkdir -p out

# 1. 棚卸し（何があって、どれが自動で読まれるか）
python3 -I build_inventory.py > out/inventory.md

# 2. 使用回数（会話の記録から。引数は日数）
python3 -I analyze_usage.py 90 > out/usage.json

# 3. 退避の計画と依存の確認（使っていない everything-claude-code 由来と、--prefix で指定したもの）
python3 -I plan_archive.py --prefix skills:old-
#    残すものから参照されているものが表示されたら、keep.json に書いて残す
#    例: {"skills": ["python-patterns"], "agents": ["planner"], "commands": []}

# 4. 退避（既定は予定だけ。--apply で ~/.claude/_archive/<年-月>/ へ移す）
python3 -I archive.py
python3 -I archive.py --apply
python3 -I archive.py --restore --month 2026-11   # 戻すとき

# 5. 長い説明文を短くする（置き換え表は descriptions-short.example.json を写して作る）
python3 -I shorten_descriptions.py descriptions-short.json
python3 -I shorten_descriptions.py descriptions-short.json --apply
```

- 使用回数は、会話の記録（`~/.claude/projects/**/*.jsonl`、サブエージェントを含む）の Skill・Agent の呼び出しと `<command-name>` から数えます。
- `keep.json`・`descriptions-short.json`・`out/` は個人の環境のものなので、git には入れません（`.gitignore` 済み）。
