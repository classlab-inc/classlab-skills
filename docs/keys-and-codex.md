---
type: Reference
title: API キーと Codex のしくみ
description: API キーを OS のダイアログで受け取って保存するしくみと、Codex があれば Codex で画像を作るしくみ。
tags: [api-key, codex, vercel-ai-gateway]
generated:
  by: claude-code/2.1.330
  at: "2026-11-29"
---

# API キーと Codex のしくみ

部品は各スキルの `scripts/lib/keys.mjs`（どのスキルも同じもの）。

## API キー

`ai-image-gen`・`ai-image-gen-pro`・`ai-gateway-llm` は、要るときに次の順でキーを探す。`tech-explainer` の声（ElevenLabs の `ELEVENLABS_API_KEY`）も同じ順で探す（2 のファイルは、`ELEVENLABS_ENV_FILE` で指したファイル → スキルのフォルダの `.env`）。

1. 環境変数（例: `AI_GATEWAY_API_KEY`）
2. スキルのフォルダの `.env`
3. 保存済みのキー（macOS はキーチェーンの `classlab-skills`、それ以外は `~/.config/classlab-skills/keys.env`、権限 600）
4. どこにも無ければ、OS のダイアログで受け取る（入力は伏せ字）。受け取ったキーで続けて実行し、3 の場所に保存して次回から使う

- キーはチャットで受け取らない。チャットで受け取ると、キーが会話の記録に平文で残るため。
- 同じキーは 1 回入れれば、3 つのスキルのすべてで使える。
- ダイアログは macOS は osascript、Windows は PowerShell の Get-Credential、Linux は zenity。画面の無い環境（SSH など）では出せないので、環境変数か `keys.env` に書く手順を表示して止まる。
- 入れ直すとき: macOS は `security delete-generic-password -s classlab-skills -a AI_GATEWAY_API_KEY`、それ以外は `keys.env` の該当行を消して、もう一度実行する。

## Codex

`ai-image-gen` は、OpenAI のモデル（`openai/*`）の画像を、次の条件で作り分ける。

| 状態 | 作り方 |
|---|---|
| Codex が入っていて、ログイン済み（`codex --version` と `codex login status` が通る） | Codex の内蔵画像生成 `image_gen`。ChatGPT の利用枠を使うので、API キーも Gateway の残高も要らない |
| Codex が無いか、未ログイン | Vercel AI Gateway。キーが無ければダイアログが出る |
| `--via gateway`（または `AI_IMAGE_GEN_VIA=gateway`） | 常に Gateway |

`AI_CODEX_AVAILABLE=1`（有る扱い）と `AI_CODEX_AVAILABLE=0`（無い扱い）で判定を上書きできる。
