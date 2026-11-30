// OpenAI 系（openai/*）の画像生成を、Vercel AI Gateway ではなく Codex の組み込み image_gen で行う。
// ChatGPT の利用枠を使うので API キーも Gateway の残高も要らない（ユーザー指示 2026-11-23）。
// image_gen は 1 セッションで 1 枚ずつしか進まないため、1 枚 = 1 回の `codex exec` として同時に立てる。
// 起動と結果の受け取りは同梱の scripts/lib/codex-gen.mjs を使う。
//
// 組み込み image_gen で指定できるのはプロンプト・参照画像・透過背景だけで、モデル・品質・大きさは選べない
// （~/.codex/skills/.system/imagegen/SKILL.md による）。
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { codexAvailable } from './lib/keys.mjs';

// 生成部品の場所。同梱の lib/codex-gen.mjs（公開版）→ 隣に置かれた ai-slide-gen（プラグイン・npx skills・~/.claude/skills のどれでも）の順に探す
const HERE = dirname(fileURLToPath(import.meta.url));
const RUNNER_CANDIDATES = [
  resolve(HERE, 'lib/codex-gen.mjs'),
  resolve(HERE, '../../ai-slide-gen/scripts/lib/codex-gen.mjs'),
  resolve(homedir(), '.claude/skills/ai-slide-gen/scripts/lib/codex-gen.mjs'),
  resolve(homedir(), '.agents/skills/ai-slide-gen/scripts/lib/codex-gen.mjs'),
];
const RUNNER = RUNNER_CANDIDATES.find((p) => existsSync(p)) ?? RUNNER_CANDIDATES[0];
const ASPECT_WORDS = {
  '16:9': 'Wide 16:9 landscape composition.',
  '9:16': 'Tall 9:16 portrait composition.',
  '4:3': '4:3 landscape composition.',
  '3:4': '3:4 portrait composition.',
  '1:1': 'Square 1:1 composition.',
};
const IGNORED = ['quality', 'size', 'final-size', 'final-mode', 'seed', 'style'];

// openai/* は、Codex が入っていてログイン済みなら Codex へ、無ければ Gateway へ。
// --via gateway か AI_IMAGE_GEN_VIA=gateway のときは常に Gateway を使う
export function useCodex(flags, env = process.env) {
  const via = String(flags.via || env.AI_IMAGE_GEN_VIA || '').toLowerCase();
  if (via === 'gateway') return false;
  if (via === 'codex') return true;
  return /^openai\//.test(String(flags.model || '')) && codexAvailable();
}

export function codexPrompt(prompt, aspect) {
  const words = aspect ? ASPECT_WORDS[aspect] || `${aspect} aspect ratio.` : '';
  return [prompt, words].filter(Boolean).join(' ');
}

// 効かない指定を 1 行で知らせる（黙って無視しない）
export function ignoredFlags(flags) {
  const used = IGNORED.filter((k) => flags[k] !== undefined && flags[k] !== false);
  return used.length ? `Codex の image_gen ではモデル・${used.join('・')} を選べないため無視します（モデルは Codex 側で決まります）` : 'Codex の image_gen ではモデルを選べません（Codex 側で決まります）';
}

async function loadRunner() {
  if (!existsSync(RUNNER)) {
    throw new Error(`Codex の生成部品が見つかりません: ${RUNNER}。ai-slide-gen を入れるか、--via gateway で Gateway を使ってください`);
  }
  return import(pathToFileURL(RUNNER).href);
}

// n 枚を同時に生成し、outDir に <prefix>-<ts>-<i>.png で置く。返すのは保存したパスの配列
export async function generateWithCodex({ prompt, n, refs = [], outDir, prefix, ts, workers = 3 }) {
  const { runCodexJob, codexCommand } = await loadRunner();
  const command = codexCommand();
  mkdirSync(outDir, { recursive: true });
  const workDir = resolve('/tmp/ai-image-gen-codex', `${prefix}-${ts}`);
  const jobs = Array.from({ length: n }, (_, i) => ({ no: i + 1, prompt, referenced_image_paths: refs }));
  const saved = new Array(n);
  const errors = [];
  let next = 0;
  const worker = async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      try {
        const { path } = await runCodexJob({ job, cwd: outDir, workDir, command });
        const dest = resolve(outDir, `${prefix}-${ts}-${job.no}.png`);
        copyFileSync(path, dest);
        saved[job.no - 1] = dest;
      } catch (error) {
        errors.push(`${job.no}: ${error.message}`);
        if (error.limit || error.fatal) next = jobs.length; // 利用枠・起動の失敗では残りを始めない
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(workers, n) }, worker));
  return { files: saved.filter(Boolean), errors, command };
}

export function writeCodexMeta({ outDir, prefix, ts, model, prompt, aspect, files, errors, command, refs }) {
  const metaPath = resolve(outDir, `${prefix}-${ts}.json`);
  writeFileSync(metaPath, JSON.stringify({
    generatedAt: new Date().toISOString(),
    via: 'codex image_gen',
    requestedModel: model,
    note: 'モデル・品質・大きさは選べない（Codex 側で決まる）。費用は ChatGPT の利用枠で、Gateway の残高は使わない',
    codex: command,
    prompt,
    aspect: aspect || null,
    refs: refs.map((r) => basename(r)),
    files,
    errors,
  }, null, 2));
  return metaPath;
}
