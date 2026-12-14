# 更新履歴

## 2026-12-14

- **追加** スキル `tech-explainer`（技術や仕組みの動く解説動画〈mp4・HTML〉を作る。図の型 28 種、ElevenLabs の声つき）を公開した。作った人と同じ絵・同じ声になるように、Chrome は Mac の標準の場所の Google Chrome を自動で使い、声の設定（Voice Library の公開の声 2 つ）をスキルに同梱し、ElevenLabs の鍵はほかのスキルと同じ順（環境変数 → .env → キーチェーン → ダイアログ）で探す。同じに出るかを確かめる `scripts/doctor.mjs`（見本を撮って同梱の基準の静止画と画素で比べる）を足した。プラグインの版は 0.5.0。

## 2026-12-12

- **追加** スキル `video-read`（手元の動画を Codex の GPT-6.3 Astra に読ませ、時刻つきの Markdown にする。複数の動画は別々の Codex で同時に読む）を公開した。Codex CLI 0.177 以降が要る。プラグインの版は 0.4.0。

## 2026-12-11

- **追加** スキル `ai-slide-gen`（資料のスライドを 1 枚ずつ画像で作り、文字を照合して PDF にする。画像の生成に Codex が要る）を公開した。社内の資料が元の見本は外し、図の見本の固有の名前は一般の言葉に置き換えた。プラグインの版は 0.3.0。
- **追加** スキル `slack-post`（AI が Slack に投稿するときの行動規範・書き方・MCP での送り方と、書き方の 5 案のサンプル）と、Slack に投稿する直前の点検 hook（`hooks/`。リンクになっていない番号・2 行以上の親投稿を止め、全員への通知は確認）。rules に `common/communication.md`（人に向けて書くときの土台、約 260 字）を足し、常に読まれる量は約 3,100 字になった。プラグインの版は 0.2.0。

## 2026-11-29

- **公開** スキル 4 個（ai-image-gen・ai-image-gen-pro・ai-gateway-llm・flow-animation）、rules（常に読まれる 7 本・場面で読まれる 5 本）、エージェント 10 個と /plan（everything-claude-code 由来、MIT）、インストーラ（install.sh・install-rules.sh・install-agents.sh・install-others.sh）、設定整理の道具（tools/config-audit）を公開した。
