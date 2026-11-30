#!/usr/bin/env node
// 別プロバイダの LLM を Vercel AI Gateway 経由で呼び出す CLI (AI SDK v7)
// Usage:
//   node llm.mjs models [--provider p] [--tag t] [--latest N] [--json]
//   node llm.mjs ask "<prompt>" --model <id> [options]
//   node llm.mjs compare "<prompt>" --models <id,id,...> [options]
//   node llm.mjs credits

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGateway, generateText } from 'ai';
import { parseArgs, parsePositiveInt, toCallOptions } from './lib/args.mjs';
import { buildUserContent, isSensitivePath, toDisplayPath } from './lib/content.mjs';
import { defaultEnvFiles, resolveApiKey } from './lib/env.mjs';
import { getKeySync } from './lib/keys.mjs';
import { filterLanguageModels, formatAnswer, formatModelList, summarizeResult } from './lib/format.mjs';

const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODELS_URL = 'https://ai-gateway.vercel.sh/v1/models';
const MODELS_FETCH_TIMEOUT_MS = 30_000;
const WEB_SEARCH_MAX_RESULTS = 5;
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const USAGE = `Usage:
  node llm.mjs models  [--provider openai] [--tag vision|reasoning|web-search] [--latest N] [--json]
  node llm.mjs ask     "<prompt>" --model <id> [options]
  node llm.mjs compare "<prompt>" --models <id>,<id>[,...] [options]
  node llm.mjs credits

Options (ask / compare):
  --system <text>      システム指示
  --file <path>        添付（繰り返し可）。画像/PDF はバイナリ、それ以外はテキストとして埋め込む
  --stdin              標準入力を添付する（git diff | node llm.mjs ask ... --stdin）
  --reasoning <level>  provider-default|none|minimal|low|medium|high|xhigh
  --max-tokens <n>     最大出力トークン
  --temperature <n>    温度
  --web                Perplexity 検索ツールを有効化（gateway 側で実行。高コスト）
  --timeout <sec>      全体タイムアウト秒（既定 540）
  --out <path>         回答をファイルに保存し、標準出力はサマリーのみにする
  --json               JSON で出力`;

// キーが環境変数と .env に無ければ、保存済みのものを探し、それも無ければ OS のダイアログで受け取って保存する（lib/keys.mjs）
function createClient() {
  const resolved = resolveApiKey({ envFiles: defaultEnvFiles(SKILL_DIR) });
  const apiKey = resolved
    ? resolved.apiKey
    : getKeySync('AI_GATEWAY_API_KEY', { label: 'Vercel AI Gateway', url: 'https://vercel.com/docs/ai-gateway/authentication' });
  return createGateway({ apiKey });
}

async function fetchModels() {
  const res = await fetch(MODELS_URL, { signal: AbortSignal.timeout(MODELS_FETCH_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`モデル一覧の取得に失敗しました (${res.status}): ${await res.text()}`);
  const body = /** @type {{ data?: object[] }} */ (await res.json());
  return body.data ?? [];
}

async function cmdModels(flags) {
  const latest = flags.latest === undefined ? undefined : parsePositiveInt(flags.latest, 'latest');
  const models = filterLanguageModels(await fetchModels(), { provider: flags.provider, tag: flags.tag, latest });
  console.log(flags.json ? JSON.stringify(models, null, 2) : formatModelList(models));
}

async function cmdCredits() {
  const credits = await createClient().getCredits();
  console.log(`残高: ${credits.balance} / 累計使用: ${credits.totalUsed}`);
}

function readAttachment(path) {
  if (!existsSync(path)) throw new Error(`--file が見つかりません: ${path}`);
  if (isSensitivePath(path)) throw new Error(`秘密情報の可能性があるため外部プロバイダへは送りません: ${path}`);
  const stat = statSync(path);
  if (!stat.isFile()) throw new Error(`--file にはファイルを指定してください: ${path}`);
  if (stat.size > MAX_ATTACHMENT_BYTES) throw new Error(`--file が大きすぎます (${stat.size} bytes > ${MAX_ATTACHMENT_BYTES}): ${path}`);
  return { path: toDisplayPath(path, process.cwd()), data: readFileSync(path) };
}

async function readStdin() {
  if (process.stdin.isTTY) throw new Error('--stdin はパイプ入力と組み合わせて使ってください（例: git diff | node llm.mjs ask ... --stdin）');
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function webSearchInstructions() {
  const today = new Date().toISOString().slice(0, 10);
  return `今日の日付は ${today} です。最新情報が必要な場合は perplexity_search で検索し、根拠となる出典 URL を示してください。`;
}

async function buildRequest(gateway, prompt, flags) {
  const { timeoutMs, instructions, ...settings } = toCallOptions(flags);
  const content = buildUserContent({
    prompt,
    files: (flags.file ?? []).map(readAttachment),
    stdinText: flags.stdin ? await readStdin() : undefined,
  });
  const mergedInstructions = [instructions, flags.web ? webSearchInstructions() : undefined].filter(Boolean).join('\n\n');
  return {
    ...settings,
    ...(mergedInstructions && { instructions: mergedInstructions }),
    ...(flags.web && { tools: { perplexity_search: gateway.tools.perplexitySearch({ maxResults: WEB_SEARCH_MAX_RESULTS }) } }),
    messages: [{ role: 'user', content }],
    timeout: timeoutMs,
  };
}

async function runModel(gateway, modelId, request) {
  const startedAt = Date.now();
  try {
    const result = await generateText({ model: gateway(modelId), ...request });
    return { ok: true, modelId, summary: summarizeResult(result), elapsedMs: Date.now() - startedAt };
  } catch (error) {
    return { ok: false, modelId, error: error instanceof Error ? error.message : String(error) };
  }
}

function renderOutcome(outcome) {
  if (!outcome.ok) return `## ${outcome.modelId}\n\n✗ エラー: ${outcome.error}\n`;
  return formatAnswer(outcome);
}

function toJson(outcome) {
  if (!outcome.ok) return { model: outcome.modelId, ok: false, error: outcome.error };
  return { model: outcome.modelId, ok: true, elapsedMs: outcome.elapsedMs, ...outcome.summary };
}

function writeOutput(path, text) {
  const absolute = resolve(path);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, text);
  return absolute;
}

// --out 指定時は本文を標準出力に流さない（Claude Code のコンテキスト節約）
// JSON の形はコマンドで固定する: ask はオブジェクト、compare は配列
function report(outcomes, flags, { asList }) {
  const rendered = flags.json
    ? JSON.stringify(asList ? outcomes.map(toJson) : toJson(outcomes[0]), null, 2)
    : outcomes.map(renderOutcome).join('\n');
  if (!flags.out) {
    console.log(rendered);
    return;
  }
  let saved;
  try {
    saved = writeOutput(flags.out, rendered);
  } catch (error) {
    // 課金済みの回答を失わないよう、保存できなければ標準出力に出す
    console.error(`✗ --out への保存に失敗したため標準出力に出します: ${error instanceof Error ? error.message : error}`);
    console.log(rendered);
    return;
  }
  console.log(`✓ 保存しました: ${saved}`);
  for (const o of outcomes) {
    const cost = o.ok && o.summary.costUsd !== null ? ` $${o.summary.costUsd.toFixed(6)}` : '';
    console.log(`  - ${o.modelId}: ${o.ok ? `OK${cost}` : `✗ ${o.error}`}`);
  }
}

function parseModelList(raw) {
  return [...new Set(String(raw).split(',').map((s) => s.trim()).filter(Boolean))];
}

async function cmdPrompt(modelIds, prompt, flags, { asList }) {
  if (!prompt) throw new Error('プロンプトを指定してください');
  if (modelIds.length === 0) throw new Error('モデルを指定してください（models コマンドで ID を確認）');
  const gateway = createClient();
  const request = await buildRequest(gateway, prompt, flags);
  const outcomes = await Promise.all(modelIds.map((id) => runModel(gateway, id, request)));
  report(outcomes, flags, { asList });
  if (outcomes.every((o) => !o.ok)) process.exitCode = 1;
}

async function main() {
  const { positional, flags } = parseArgs(process.argv.slice(2));
  const [command, prompt, ...extra] = positional;
  if (!command || flags.help) {
    console.log(USAGE);
    return;
  }
  if (extra.length > 0) {
    throw new Error(`余分な引数があります: ${extra.join(' ')}\nプロンプトは 1 つの引数として引用符で囲んでください`);
  }
  switch (command) {
    case 'models':
      return cmdModels(flags);
    case 'credits':
      return cmdCredits();
    case 'ask':
      if (!flags.model) throw new Error('--model を指定してください');
      return cmdPrompt([flags.model], prompt, flags, { asList: false });
    case 'compare':
      return cmdPrompt(parseModelList(flags.models ?? ''), prompt, flags, { asList: true });
    default:
      throw new Error(`不明なコマンド: ${command}\n\n${USAGE}`);
  }
}

main().catch((error) => {
  console.error(`✗ ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
