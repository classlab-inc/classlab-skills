# ドキュメント（OKF）

- 資料・ナレッジの Markdown は、Open Knowledge Format（OKF v0.3、https://github.com/open-knowledge-format/open-knowledge-format ）で書いて管理する。
- 1 ファイル 1 概念で、ファイルのパスがその概念の ID になる。ほかの資料へは、相対パスか資料のフォルダの頭からの `/` パスで、普通の Markdown リンクを張る。
- 先頭に YAML frontmatter を付ける。`type` は必須（例: Reference・Playbook・Decision・Metric・API Endpoint）。`title`・`description`（1 文）・`tags` も付ける。
  - 元にした資料があれば `sources`（`resource` は必須）に書く。
  - AI が書いたら `generated: {by: claude-code/<版>, at: <日時>}`。人が確かめたら `verified: [{by: "human:<id>", at: <日時>}]`。
  - 下書きは `status: draft`。古くなったら `status: deprecated` と `superseded_by`。
- 資料のフォルダの頭には `index.md`（`okf_version: "0.3"`・title・description・license と、各資料へのリンクと 1 行の説明）を置く。変更は `log.md`（日付の見出しで新しい順）に書く。この 2 つは予約名なので、概念の資料には使わない。
- 書いたら、OKF の validate.py（公式の okf-generate スキルに同梱）で確かめる。
- 対象外: CLAUDE.md・AGENTS.md・README.md・SKILL.md・rules・メモリなどの設定ファイル。既存の資料をまとめて OKF に書き換えるときは、先に相談する。
