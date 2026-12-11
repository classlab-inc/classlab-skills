// スクリプトの外で画像を生成する流れ（Codex の内蔵画像生成 image_gen）。
// jobs で依頼（プロンプトと参照画像）を build/jobs.json に書き出し、生成された画像を ingest で取り込む。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { replaceFile } from './state.mjs';

export const EXTERNAL_ENGINE = 'codex-image_gen';
// 縦横比のずれの許容。1920×1080 に引き伸ばしても文字の歪みが目に見えない範囲（Codex の 16:9 は 1672×941 で 0.1% 未満）
const ASPECT_TOLERANCE = 0.02;
// Codex の image_gen は大きさを引数で選べず、プロンプトから決める。正方形で返らないよう先頭で求める
const ASPECT_RULE = '出力する画像は横長 16:9 の 1 枚（正方形や縦長にしない）。';

export function checkAspect(size, target) {
  const diff = Math.abs(size.w / size.h / (target.w / target.h) - 1);
  return { ok: diff <= ASPECT_TOLERANCE, diff };
}

export function externalPrompt(prompt) {
  return `${ASPECT_RULE}\n${prompt}`;
}

export function editPrompt(instruction) {
  return `この画像を編集する。${instruction}。指示した部分以外（ほかの文字・構図・色・人物・光）は一切変えない。新しい文字やロゴを足さない。`;
}

// ingest の位置引数（<No> <画像> の繰り返し）
export function parseIngestPairs(args, total) {
  if (args.length === 0 || args.length % 2 !== 0) throw new Error('使い方: deck.mjs ingest <deck.json> <No> <画像> [<No> <画像> ...]（No と画像を組で指定）');
  const pairs = [];
  for (let i = 0; i < args.length; i += 2) {
    const no = Number(args[i]);
    if (!Number.isInteger(no) || no < 1 || no > total) throw new Error(`No は 1〜${total} で指定してください: ${args[i]}`);
    pairs.push({ no, image: args[i + 1] });
  }
  return pairs;
}

// 同じ生成の依頼で 2 枚目が来たら良い方を採る（build の「合わなければ 1 回だけ作り直す」と同じ）。
// 1 枚目と編集は新しい方を採る（内容を変えた・直したので、前の版とは比べない）
export function pickCandidate(job, current, next, better) {
  if (job.kind === 'generate' && job.candidates.length > 0 && current) return better(current, next);
  return next;
}

// 取り込んだ後にすること。生成の 1 枚目の文字が合わなければ、もう 1 回だけ作り直しを求める
export function nextStep(job, status) {
  return job.kind === 'generate' && job.candidates.length === 1 && status === 'fail' ? 'retry' : 'done';
}

// revert で戻れる版の履歴。同じ依頼で採らなかった候補は外す
export function historyAfter(history, jobCandidates, adopted) {
  return [...(history || []).filter((p) => !jobCandidates.includes(p)), adopted];
}

export function pendingJobs(jobs) {
  return jobs.filter((j) => !j.candidates?.length);
}

// 新しい依頼で同じ枚の依頼だけを差し替える（jobs と edit-job を交互に使っても、取り込み前の依頼を失わない）
export function mergeJobs(existing, fresh) {
  const nos = new Set(fresh.map((j) => j.no));
  return [...(existing || []).filter((j) => !nos.has(j.no)), ...fresh].sort((a, b) => a.no - b.no);
}

// 編集の依頼を書いた後で、元の版が変わったか（引き直し・revert・内容の変更）。同じ依頼で取り込んだ版なら変わっていない
export function editSourceChanged(job, entry) {
  return entry.hash !== job.hash || !(entry.raw === job.referenced_image_paths[0] || job.candidates.includes(entry.raw));
}

const jobsFile = (buildDir) => resolve(buildDir, 'jobs.json');

export function loadJobs(buildDir, { required = true } = {}) {
  const p = jobsFile(buildDir);
  if (!existsSync(p)) {
    if (!required) return { jobs: [] };
    throw new Error(`${p} がありません。先に deck.mjs jobs（または edit-job）で依頼を書き出してください`);
  }
  return JSON.parse(readFileSync(p, 'utf8'));
}

export function saveJobs(buildDir, data) {
  const p = jobsFile(buildDir);
  const tmp = `${p}.${process.pid}.tmp`;
  const content = JSON.stringify(data, null, 2);
  writeFileSync(tmp, content);
  replaceFile(tmp, p, content);
  return p;
}

// 依頼ごとにプロンプトを build/prompts/ に書き出す（image_gen に一字も変えずに渡すため）
export function writePrompt(buildDir, name, prompt) {
  const dir = resolve(buildDir, 'prompts');
  mkdirSync(dir, { recursive: true });
  const p = resolve(dir, `${name}.txt`);
  writeFileSync(p, `${prompt}\n`);
  return p;
}
