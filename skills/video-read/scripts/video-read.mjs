#!/usr/bin/env node
// 動画を Codex（既定 GPT-6.3 Astra）に読ませ、動画ごとの Markdown と results.json を書く。
// 1 本 = 1 つの `codex exec`。--concurrency 本まで同時に走らせる。
// 標準出力: できた Markdown のパス（1 行 1 本）。標準エラー: 進み具合と失敗の理由
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { codexCommand, readVideo, stopAll } from './lib/codex.mjs';
import { runPool } from './lib/pool.mjs';
import { outputNames, parseCli, USAGE, VIDEO_EXT } from './lib/request.mjs';

const say = (msg) => process.stderr.write(`${msg}\n`);

// 見つからない・動画でないものを、Codex を呼ぶ前にまとめて返す
function findProblems(paths) {
  return paths.flatMap((p) => {
    if (!existsSync(p) || !statSync(p).isFile()) return [`見つかりません: ${p}`];
    if (!VIDEO_EXT.has(extname(p).toLowerCase())) return [`動画ではありません（対応: ${[...VIDEO_EXT].join(' ')}）: ${p}`];
    return [];
  });
}

function summarize(jobs, results) {
  return jobs.map((job, i) => {
    const r = results[i];
    const base = { video: job.video, status: r.status };
    // 失敗・未着手の行には output を書かない（前回の md が残っていても、今回の結果と取り違えないように）
    if (r.status === 'ok') return { ...base, output: job.outFile, seconds: r.value.seconds, ...(r.value.warning && { warning: r.value.warning }) };
    if (r.status === 'error') return { ...base, kind: r.error.kind ?? 'other', error: r.error.message };
    return base;
  });
}

// Ctrl+C や kill で止められたら、走っている codex も止め、残りは始めない（2 回目はすぐ終える）
function watchSignals() {
  let isStopping = false;
  const onSignal = () => {
    if (isStopping) process.exit(130);
    isStopping = true;
    say('止めています。走っている codex を止め、残りの動画は始めません。');
    stopAll();
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
}

async function main() {
  let opts;
  try {
    opts = parseCli(process.argv.slice(2));
  } catch (err) {
    say(`${err.message}\n\n${USAGE}`);
    return 2;
  }
  const videos = opts.videos.map((v) => resolve(v));
  const problems = findProblems(videos);
  if (problems.length) {
    problems.forEach(say);
    return 1;
  }
  const command = codexCommand();
  if (!command) {
    say('codex が見つかりません。Codex CLI を入れるか、環境変数 VIDEO_READ_CODEX に codex の場所を指定してください。');
    return 1;
  }
  const outDir = resolve(opts.out ?? join(dirname(videos[0]), 'video-read'));
  mkdirSync(outDir, { recursive: true });
  const names = outputNames(videos);
  const jobs = videos.map((video, i) => ({ video, outFile: join(outDir, names[i]) }));
  watchSignals();
  const total = jobs.length;
  say(`${total} 本を ${opts.model}（${opts.effort}）で読みます。同時 ${Math.min(opts.concurrency, total)} 本。結果: ${outDir}`);

  const results = await runPool(jobs, opts.concurrency, async (job, i) => {
    const tag = `[${i + 1}/${total}] ${basename(job.video)}`;
    say(`${tag} 開始`);
    try {
      const r = await readVideo({
        video: job.video, cwd: dirname(job.video), outFile: job.outFile, model: opts.model, effort: opts.effort,
        ask: opts.ask, timeoutMs: opts.timeoutMin * 60_000, command,
      });
      say(`${tag} 完了（${r.seconds} 秒）`);
      if (r.warning) say(`${tag} 注意: ${r.warning}`);
      return r;
    } catch (err) {
      say(`${tag} 失敗: ${err.message}`);
      throw err;
    }
  });

  const rows = summarize(jobs, results);
  rows.filter((r) => r.status === 'ok').forEach((r) => process.stdout.write(`${r.output}\n`));
  writeFileSync(join(outDir, 'results.json'), `${JSON.stringify(rows, null, 2)}\n`);
  const hints = [...new Set(results.map((r) => r.error?.hint).filter(Boolean))];
  hints.forEach((h) => say(`→ ${h}`));
  const skipped = rows.filter((r) => r.status === 'skipped').length;
  if (skipped) say(`→ 残りの ${skipped} 本は始めていません。`);
  const ok = rows.filter((r) => r.status === 'ok').length;
  say(`終わりました: ${ok}/${total} 本`);
  return ok === total ? 0 : 1;
}

process.exitCode = await main().catch((err) => {
  say(`止まりました: ${err.message}`);
  return 1;
});
