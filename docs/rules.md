---
type: Reference
title: rules の構成と読まれるタイミング
description: Claude Code に入れる rules（常に読まれる 8 本と、場面で読まれる 5 本）の中身と読まれる条件。
tags: [claude-code, rules]
generated:
  by: claude-code/2.1.330
  at: "2026-11-29"
sources:
  - resource: https://code.claude.com/docs/en/memory.md
  - resource: https://github.com/affaan-m/everything-claude-code
---

# rules の構成と読まれるタイミング

everything-claude-code のルール 71 本（常に読まれる量 約 2 万字）を、ECRS（削除・結合・置き換え・簡素化）で分解し直したもの。常に読まれる量は約 3,100 字。

## 常に読まれる（`paths:` なし、8 本）

| ファイル | 中身 |
|---|---|
| `common/workflow.md` | 進め方。作る前に既存のものを確かめる、大きな変更は計画して合意を取る、終わる前に確かめる |
| `common/coding.md` | コード。周りに合わせる、小さく保つ、エラー処理、入力の検証、命名は言語の慣例 |
| `common/security.md` | 秘密情報、SQL・HTML のエスケープ、認証・認可、問題を見つけたら止めて直す |
| `common/git.md` | コミットメッセージの形、PR の書き方 |
| `common/review.md` | レビューの使いどころと重大度ごとの扱い |
| `common/tdd.md` | テスト駆動の方針。本番・継続保守のコードは設計でテストを決めて TDD。試作・軽いツールは、やるかを着手前に 1 回相談する |
| `common/docs.md` | 資料は OKF（Open Knowledge Format v0.3）で書く |
| `common/communication.md` | 人に向けて書くとき。読み手と求める反応を先に決める、結論から読み手の言葉で、事実と推測を分ける、取り消せない送信は先に見せる。Slack の細かい決まりは常に読ませず、`slack-post` スキルと投稿前の hook に置く |

## 場面で読まれる（`paths:` あり、5 本）

対象のファイルを Read・Write・Edit したとき（Bash で 1 ファイルを読んだときも）に読まれる。

| ファイル | 読まれる条件 | 中身 |
|---|---|---|
| `common/testing.md` | ファイル名かフォルダ名に テスト・test・Test・TEST を含む（資料も）、`*.spec.*`、`e2e/`、テストの設定ファイル | テストの書き方の細目 |
| `typescript/style.md` | `*.ts`・`*.tsx`・`*.js`・`*.jsx` | 型・React・JSDoc |
| `python/style.md` | `*.py`・`*.pyi` | PEP 8・型注釈・dataclass |
| `php/style.md` | `*.php`・`composer.json` | PSR-12・DTO・SQL・CSRF |
| `dart/style.md` | `*.dart`・`pubspec.yaml` など | 不変・null 安全・非同期・秘密情報 |

## 入れ方

`bash scripts/install-rules.sh --yes` で `~/.claude/rules` に入れる（既存の rules は `rules.bak-<日時>` に退避）。`--project` を付けると、今いるフォルダの `.claude/rules` に入れる。Claude Code のプラグインは rules を同梱できないので、インストーラで写す。
