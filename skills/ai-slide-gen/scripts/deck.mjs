#!/usr/bin/env node
// ai-slide-gen — gpt-image-2.5 で営業資料のスライドを生成し、ロゴを重ねて PDF にまとめる。
//   node deck.mjs check  <deck.json> [--prompts]
//   node deck.mjs build  <deck.json> [--only 1,3-5] [--force] [--draft] [--concurrency 4] [--no-retry] [--via codex|gateway]
//   node deck.mjs fix    <deck.json> <No> "<直す指示>" [--via codex|gateway]
// OpenAI のモデル（openai/*）は、build も fix も Codex の image_gen を並列で使う（gen と同じ）。API を使うのは --via gateway のときだけ。
//   node deck.mjs revert <deck.json> <No>
//   node deck.mjs qa     <deck.json>
//   node deck.mjs pdf    <deck.json> [--out file.pdf] [--allow-issues]
// Codex の内蔵画像生成を使うとき（API を呼ばない）:
//   node deck.mjs jobs      <deck.json> [--only 1,3-5] [--force]
//   node deck.mjs edit-job  <deck.json> <No> "<直す指示>"
//   node deck.mjs ingest    <deck.json> <No> <画像> [<No> <画像> ...]
//   node deck.mjs gen       <deck.json> [--only 1,3-5] [--force] [--workers 4] [--no-retry]   依頼を別々の codex exec で同時に生成して取り込む
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { arch, tmpdir } from 'node:os';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseConcurrency, parseOnly } from './lib/args.mjs';
import { loadApiKey } from './lib/env.mjs';
import { EXTERNAL_ENGINE, checkAspect, editPrompt, editSourceChanged, externalPrompt, historyAfter, loadJobs, mergeJobs, nextStep, parseIngestPairs, pendingJobs, pickCandidate, saveJobs, writePrompt } from './lib/external.mjs';
import { codexCandidates, codexSpawn, runCodexJob } from './lib/codex-gen.mjs';
import { isCurrent, viaCodex } from './lib/engine.mjs';
import { requestImage } from './lib/gateway.mjs';
import { buildSlide } from './lib/layouts.mjs';
import { lintDeck, lintSlide } from './lib/lint.mjs';
import { contactSheet, finalize, imageSize, importImage, makePdf, parseSize, toPdfJpeg } from './lib/post.mjs';
import { loadModule } from './lib/deps.mjs';
import { ensureOcr, ocrImage } from './lib/ocr.mjs';
import { linkListPages, resolveDeckLinks } from './lib/links.mjs';
import { better, qaSlide } from './lib/qa.mjs';
import { writeQaReport } from './lib/report.mjs';
import { acquireLock, loadState, rawPath, saveState } from './lib/state.mjs';
import { listThemes, loadTheme } from './lib/theme.mjs';

const SCRIPTS_DIR = dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = resolve(SCRIPTS_DIR, '..');
// 資料（deck.json の theme）ごとに読み込むテーマ。1 回の実行で扱う資料は 1 つなので、読み込み後は変えない。
let THEME = null;
const DEFAULT_CONCURRENCY = 4;
// gen で同時に立てる codex exec の数。並べすぎると利用枠の 429 が出やすい
const DEFAULT_WORKERS = 4;
const pad2 = (n) => String(n).padStart(2, '0');
const log = (...a) => console.error(...a);

async function loadDeck(path, { lock = true } = {}) {
  if (!path) throw new Error('deck.json のパスを指定してください');
  const deckPath = resolve(path);
  if (!existsSync(deckPath)) throw new Error(`見つかりません: ${deckPath}`);
  const deck = JSON.parse(readFileSync(deckPath, 'utf8'));
  if (!deck.title) throw new Error('deck.json に title がありません');
  if (!Array.isArray(deck.slides) || deck.slides.length === 0) throw new Error('deck.json に slides がありません');
  const dir = dirname(deckPath);
  const buildDir = resolve(dir, 'build');
  for (const sub of ['raw', 'slides', 'pdf']) mkdirSync(resolve(buildDir, sub), { recursive: true });
  if (lock) acquireLock(buildDir);
  THEME = await loadTheme(deck.theme, { brand: deck.brand });
  return { deck, dir, buildDir, theme: THEME };
}

function buildAll(deck) {
  const total = deck.slides.length;
  return deck.slides.map((s, i) => buildSlide({ ...(deck.defaults || {}), ...s }, THEME, { index: i + 1, total, product: deck.product, motifs: deck.motifs }));
}

function genSettings(flags) {
  const m = flags.draft ? THEME.models.draft : THEME.models.final;
  const size = flags.draft ? THEME.canvas.draftGenerate : THEME.canvas.generate;
  return { model: m.model, quality: m.quality, size };
}

// Codex の image_gen はモデル・大きさ・品質を選べないので、内容の印（hash）には生成の手段だけを入れる
const EXTERNAL_GEN = { engine: EXTERNAL_ENGINE };

function hashOf(built, gen) {
  const key = JSON.stringify({ p: built.prompt, r: built.reference, ...gen });
  return createHash('sha1').update(key).digest('hex').slice(0, 10);
}

function referenceImages(built) {
  return built.reference ? THEME.referencesByLayout[built.layout] || THEME.references : [];
}

// 生成の前に、仕上げ（縮小・ロゴ・ページ番号の合成）がこの環境で動くかを試す。動かないまま生成すると、生成の手間が無駄になる
async function preflight(theme) {
  const dir = mkdtempSync(resolve(tmpdir(), 'ai-slide-preflight-'));
  try {
    const raw = resolve(dir, 'raw.png');
    const sharp = await loadModule('sharp');
    await sharp({ create: { width: 1672, height: 941, channels: 3, background: '#F7F8F8' } }).png().toFile(raw);
    for (const overlay of ['cover', 'footer', 'closing']) {
      await finalize({ raw, out: resolve(dir, `${overlay}.png`), theme, tone: 'light', bg: 'light', overlay, index: 12, total: 34 });
    }
  } catch (err) {
    throw new Error(`仕上げ（ロゴ・ページ番号の合成）がこの環境で動きません: ${err.message}`);
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // 一時フォルダが消せなくても、試しは済んでいる
    }
  }
}

// 並行して処理する。何度送っても通らない失敗（err.fatal）が出たら、残りは始めずに止める。
async function pool(items, n, fn) {
  const results = new Array(items.length);
  let next = 0;
  let fatal = null;
  const worker = async () => {
    while (next < items.length) {
      const k = next++;
      if (fatal) { results[k] = { error: new Error('前の失敗のため、生成を始めませんでした'), skipped: true }; continue; }
      try { results[k] = await fn(items[k], k); } catch (err) {
        results[k] = { error: err };
        if (err.fatal) fatal = err;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return results;
}

// 文字認識が失敗しても、課金済みの画像は捨てずに「不一致」として残す
async function safeQa(ocr, raw, built) {
  try {
    return await qaSlide({ ocr, raw, built, theme: THEME });
  } catch (err) {
    return { status: 'fail', score: 0, extras: 0, issues: [`照合できませんでした: ${err.message}`], zone: null, ocr: [] };
  }
}

async function generateCandidate({ apiKey, built, gen, path, ocr }) {
  const r = await requestImage({ apiKey, ...gen, prompt: built.prompt, images: referenceImages(built), log });
  writeFileSync(path, r.buffer);
  return { raw: path, qa: await safeQa(ocr, path, built), cost: r.cost, seconds: r.seconds };
}

const existing = (list) => [...new Set((list || []).filter((p) => existsSync(p)))];

// 1 枚分の生成。候補ができるたびに state.json へ記録する（途中で失敗しても課金済みの画像を失わない）
async function buildOne({ b, no, ctx }) {
  const { state, buildDir, gen, flags } = ctx;
  const hash = hashOf(b, gen);
  const prev = state.slides[no];
  if (!flags.force && isCurrent(prev?.hash, [hash, hashOf(b, EXTERNAL_GEN)]) && existsSync(prev.raw)) {
    prev.qa = await safeQa(ctx.ocr, prev.raw, b); // 照合の規則が変わっても結果が最新になるよう、再利用時も照合し直す
    log(`  ${pad2(no)} 変更なし（再利用。照合 ${prev.qa.status}）`);
    return prev;
  }
  const baseHistory = existing(prev?.history);
  const record = (cand, cost) => {
    state.slides[no] = { hash, layout: b.layout, raw: cand.raw, qa: cand.qa, history: existing([...baseHistory, cand.raw]), model: gen.model };
    state.totalCost = (state.totalCost || 0) + cost;
    saveState(buildDir, state);
  };
  const first = await generateCandidate({ ...ctx, built: b, path: rawPath(buildDir, no, b.layout, hash) });
  record(first, first.cost);
  log(`  ${pad2(no)} 生成 ${first.seconds.toFixed(0)} 秒 → ${first.qa.status}（文字 ${first.qa.score}）`);
  if (first.qa.status !== 'fail' || flags['no-retry']) return state.slides[no];
  try {
    const second = await generateCandidate({ ...ctx, built: b, path: rawPath(buildDir, no, b.layout, `${hash}-b`) });
    const best = better(first, second);
    record(best, second.cost);
    log(`  ${pad2(no)} 作り直し → ${second.qa.status}（文字 ${second.qa.score}）。採用: ${basename(best.raw)}`);
  } catch (err) {
    log(`  ${pad2(no)} 作り直しに失敗（1 回目を残す）: ${err.message}`);
  }
  return state.slides[no];
}

// capture 型の画面の写しの場所（deck.json からの相対パスか絶対パス）。build は常に deck.json の隣
const captureImage = (b, deckDir) => resolve(deckDir, b.compose.image);
const composeOf = (b, deckDir) => (b.compose ? { ...b.compose, image: captureImage(b, deckDir) } : null);

async function finalizeAll({ deck, built, state, buildDir }) {
  const total = deck.slides.length;
  const deckDir = dirname(buildDir);
  const finals = [];
  for (const [i, b] of built.entries()) {
    const e = state.slides[i + 1];
    if (!e || !existsSync(e.raw)) continue;
    const out = resolve(buildDir, 'slides', `${pad2(i + 1)}.png`);
    try {
      await finalize({ raw: e.raw, out, theme: THEME, tone: b.tone, bg: b.bg, overlay: b.overlay, index: i + 1, total, compose: composeOf(b, deckDir), sources: b.sources });
    } catch (err) {
      throw new Error(`${pad2(i + 1)} 枚目の仕上げ（ロゴ・ページ番号の合成）に失敗しました: ${err.message}`);
    }
    e.final = out;
    finals.push(out);
  }
  return finals;
}

function reportRows(deck, built, state) {
  return built.map((b, i) => {
    const e = state.slides[i + 1];
    const lint = lintSlide({ ...(deck.defaults || {}), ...deck.slides[i] }, THEME);
    if (!e || !existsSync(e.raw)) return { index: i + 1, layout: b.layout, status: 'none', score: null, issues: [], lint, review: b.review };
    return { index: i + 1, layout: b.layout, status: e.qa.status, score: e.qa.score, issues: e.qa.issues, lint, review: b.review, engine: e.qa.engine };
  });
}

async function writeOutputs(ctx) {
  const finals = await finalizeAll(ctx);
  saveState(ctx.buildDir, ctx.state);
  const rows = reportRows(ctx.deck, ctx.built, ctx.state);
  const qaPath = writeQaReport({ buildDir: ctx.buildDir, deck: ctx.deck, rows });
  const sheet = finals.length ? await contactSheet(finals, resolve(ctx.buildDir, 'contact-sheet.png')) : null;
  return { rows, qaPath, sheet };
}

function printRows(rows) {
  const mark = { ok: 'ok  ', warn: '要確認', fail: '不一致', none: '未生成' };
  for (const r of rows) {
    const score = r.score == null ? '  —  ' : r.score.toFixed(3);
    log(`  ${pad2(r.index)} ${r.layout.padEnd(8)} ${mark[r.status] || r.status}  文字 ${score}  指摘 ${r.issues.length}  点検 ${r.lint.length}`);
  }
}

function printPaths({ qaPath, sheet }) {
  log(`品質確認: ${qaPath}`);
  log(`一覧画像: ${sheet ?? '（まだ生成した枚がありません）'}`);
}

// 資料全体の点検の結果（略語・用語集・表記・言い切り・構成・却下した内容・tech の資料の形）。警告では止めない
function logDeckLint(found) {
  if (!found.length) return log('\n資料全体: 指摘なし');
  const mark = { error: 'エラー', warn: '警告', info: '情報' };
  log(`\n資料全体: ${found.length} 件`);
  found.forEach((f) => log(`  - [${mark[f.level] || f.level}] ${f.message}`));
}

// 資料全体の点検でエラー（tech の資料の形の決まり）があれば、生成に入らずに止める。
// 作った枚がある資料を --only で作り直すとき（途中からの再開や、決まりができる前の資料）は止めずに知らせる。
// fix は 1 枚を直すだけで資料の形を変えないので、呼ばない（enforceShape: false）。
function stopOnDeckErrors(deck, theme, { dir, buildDir, flags = {} }) {
  const errors = lintDeck(deck, theme, { deckDir: dir }).filter((f) => f.level === 'error');
  if (!errors.length) return;
  const resuming = Boolean(flags.only) && Object.keys(loadState(buildDir).slides || {}).length > 0;
  errors.forEach((f) => log(`  - [${resuming ? '警告' : 'エラー'}] ${f.message}`));
  if (resuming) {
    log('  （作った枚がある資料の --only なので止めずに進める。資料全体を作り直す前に deck.json を直す）');
    return;
  }
  throw new Error(`資料の構成が tech の決まりを満たしていません（${errors.length} 件）。deck.json を直し、check を通してから生成してください`);
}

async function cmdCheck(pos, flags) {
  const { deck, dir } = await loadDeck(pos[0], { lock: false });
  log(`テーマ: ${THEME.id}（${THEME.title || ''}）／ 使えるテーマ: ${listThemes().join(', ')}`);
  let errors = 0;
  deck.slides.forEach((s, i) => {
    const slide = { ...(deck.defaults || {}), ...s };
    try {
      const b = buildSlide(slide, THEME, { index: i + 1, total: deck.slides.length, product: deck.product });
      const lint = lintSlide(slide, THEME);
      log(`${pad2(i + 1)} ${b.layout.padEnd(8)} ${b.tone.padEnd(5)} 文字 ${b.expect.length} 行${b.review.length ? `  目視 ${b.review.length} 項目` : ''}${lint.length ? `  点検 ${lint.length} 件` : ''}`);
      lint.forEach((w) => log(`     - ${w}`));
      if (b.compose && !existsSync(captureImage(b, dir))) {
        errors++;
        log(`     エラー: 画面の写しの画像が見つかりません: ${captureImage(b, dir)}`);
      }
      if (flags.prompts) log(`---\n${b.prompt}\n---`);
    } catch (err) {
      errors++;
      log(`${pad2(i + 1)} エラー: ${err.message}`);
    }
  });
  const whole = lintDeck(deck, THEME, { deckDir: dir });
  logDeckLint(whole);
  errors += whole.filter((f) => f.level === 'error').length;
  if (viaCodex(genSettings(flags).model, flags)) {
    log('\n生成: Codex の image_gen を並列で使う（OpenAI のモデルのため）。API の費用はかからない（ChatGPT の利用枠を使う）');
    log(`API で作るとき（--via gateway）の概算: 約 $${(deck.slides.length * THEME.costPerSlide).toFixed(2)}（${deck.slides.length} 枚 × $${THEME.costPerSlide}）`);
  } else {
    log(`\n概算費用（API）: 約 $${(deck.slides.length * THEME.costPerSlide).toFixed(2)}（${deck.slides.length} 枚 × $${THEME.costPerSlide}。文字が合わない枚は 1 回作り直すので最大 2 倍）`);
  }
  if (errors) process.exitCode = 1;
}

async function cmdBuild(pos, flags) {
  await loadDeck(pos[0], { lock: false }); // テーマ（使うモデル）を知るため。鍵は振り分けた先で取る
  const model = genSettings(flags).model;
  if (viaCodex(model, flags)) {
    log(`${model} は OpenAI のモデルなので、Codex の image_gen で並列に生成します（API を使うときは --via gateway）`);
    if (flags.draft) log('Codex ではモデル・大きさを選べないため、--draft は無視します');
    return cmdGen(pos, flags);
  }
  const concurrency = parseConcurrency(flags.concurrency, DEFAULT_CONCURRENCY);
  const { deck, dir, buildDir, theme } = await loadDeck(pos[0]);
  stopOnDeckErrors(deck, theme, { dir, buildDir, flags });
  const built = buildAll(deck);
  const only = parseOnly(flags.only, built.length);
  const gen = genSettings(flags);
  const ctx = { apiKey: loadApiKey(SKILL_DIR), ocr: await ensureOcr(), state: loadState(buildDir), buildDir, gen, flags };
  await preflight(THEME);
  const targets = built.map((b, i) => ({ b, no: i + 1 })).filter(({ no }) => !only || only.has(no));
  log(`テーマ: ${THEME.id} ／ 生成: ${targets.length} 枚 ／ ${gen.model} ${gen.size} ${gen.quality} ／ 同時 ${concurrency}`);
  const results = await pool(targets, concurrency, (t) => buildOne({ ...t, ctx }));
  const failed = results.map((r, k) => ({ r, no: targets[k].no })).filter(({ r }) => !r || r.error);
  failed.filter(({ r }) => !r?.skipped).forEach(({ r, no }) => log(`  ${pad2(no)} 失敗: ${r?.error?.message ?? '結果がありません'}`));
  const skipped = failed.filter(({ r }) => r?.skipped).map(({ no }) => pad2(no));
  if (skipped.length) log(`  止めた枚（${skipped.length} 枚）: ${skipped.join(', ')}。原因を直してから同じコマンドを実行すると、ここから続けます`);
  const out = await writeOutputs({ deck, built, state: ctx.state, buildDir });
  log('\n結果:');
  printRows(out.rows);
  log('');
  printPaths(out);
  log(`累計の概算費用: $${(ctx.state.totalCost || 0).toFixed(2)}`);
  if (failed.length) process.exitCode = 1;
}

// fix と edit-job の対象（生成済みの 1 枚）を確かめる
function editTarget(deck, buildDir, pos, command) {
  const no = Number(pos[1]);
  const instruction = pos[2];
  if (!Number.isInteger(no) || !instruction) throw new Error(`使い方: deck.mjs ${command} <deck.json> <No> "<直す指示>"`);
  const built = buildAll(deck);
  if (no < 1 || no > built.length) throw new Error(`No は 1〜${built.length} で指定してください: ${pos[1]}`);
  const state = loadState(buildDir);
  const e = state.slides[no];
  if (!e || !existsSync(e.raw)) throw new Error(`${no} 枚目はまだ生成されていません。先に生成してください`);
  return { no, instruction, built, state, e };
}

async function cmdFix(pos, flags) {
  await loadDeck(pos[0], { lock: false });
  const fixModel = THEME.models.fix.model;
  if (viaCodex(fixModel, flags)) {
    log(`${fixModel} は OpenAI のモデルなので、Codex の image_gen で直します（API を使うときは --via gateway）`);
    await cmdEditJob(pos);
    return cmdGen([pos[0]], { ...flags, only: String(Number(pos[1])) }, { enforceShape: false });
  }
  const { deck, buildDir } = await loadDeck(pos[0]);
  const { no, instruction, built, state, e } = editTarget(deck, buildDir, pos, 'fix');
  const apiKey = loadApiKey(SKILL_DIR);
  const ocr = await ensureOcr();
  const m = THEME.models.fix;
  const prompt = editPrompt(instruction);
  log(`${pad2(no)} を編集: ${instruction}`);
  const r = await requestImage({ apiKey, model: m.model, quality: m.quality, size: THEME.canvas.generate, prompt, images: [e.raw], log });
  const raw = rawPath(buildDir, no, e.layout, 'fix');
  writeFileSync(raw, r.buffer);
  const qa = await safeQa(ocr, raw, built[no - 1]);
  state.slides[no] = { ...e, raw, qa, history: existing([...(e.history || []), raw]) };
  state.totalCost = (state.totalCost || 0) + r.cost;
  saveState(buildDir, state);
  log(`編集 ${r.seconds.toFixed(0)} 秒 → ${qa.status}（文字 ${qa.score}）`);
  qa.issues.forEach((i) => log(`  - ${i}`));
  log(`元に戻すとき: deck.mjs revert <deck.json> ${no}`);
  const out = await writeOutputs({ deck, built, state, buildDir });
  printRows(out.rows.filter((x) => x.index === no));
  printPaths(out);
}

async function cmdRevert(pos) {
  const { deck, buildDir } = await loadDeck(pos[0]);
  const no = Number(pos[1]);
  const built = buildAll(deck);
  if (!Number.isInteger(no) || no < 1 || no > built.length) throw new Error('使い方: deck.mjs revert <deck.json> <No>');
  const state = loadState(buildDir);
  const e = state.slides[no];
  const history = existing(e?.history);
  const idx = history.lastIndexOf(e?.raw);
  if (!e || idx < 1) throw new Error(`${no} 枚目に戻せる前の版がありません`);
  const raw = history[idx - 1];
  const qa = await safeQa(await ensureOcr(), raw, built[no - 1]);
  state.slides[no] = { ...e, raw, qa, history: history.slice(0, idx) };
  saveState(buildDir, state);
  const out = await writeOutputs({ deck, built, state, buildDir });
  log(`${pad2(no)} を前の版に戻しました: ${basename(raw)}`);
  printRows(out.rows.filter((x) => x.index === no));
}

async function cmdQa(pos) {
  const { deck, buildDir } = await loadDeck(pos[0]);
  const built = buildAll(deck);
  const ocr = await ensureOcr();
  const state = loadState(buildDir);
  for (const [i, b] of built.entries()) {
    const e = state.slides[i + 1];
    if (e && existsSync(e.raw)) e.qa = await safeQa(ocr, e.raw, b);
  }
  const out = await writeOutputs({ deck, built, state, buildDir });
  printRows(out.rows);
  printPaths(out);
}

// 新しい依頼を jobs.json に足す（同じ枚の依頼は差し替え、ほかの依頼は残す）
function addJobs(buildDir, deckPath, fresh) {
  const jobs = mergeJobs(loadJobs(buildDir, { required: false }).jobs, fresh);
  return { file: saveJobs(buildDir, { deck: resolve(deckPath), engine: EXTERNAL_ENGINE, updatedAt: new Date().toISOString(), jobs }), jobs };
}

function printJobs({ file, jobs }, fresh) {
  fresh.forEach((j) => log(`  ${pad2(j.no)} ${j.layout.padEnd(8)} ${j.kind === 'edit' ? '編集' : '生成'}  参照画像 ${j.referenced_image_paths.length} 枚  ${j.promptFile}`));
  const freshNos = new Set(fresh.map((j) => j.no));
  const others = pendingJobs(jobs).filter((j) => !freshNos.has(j.no)).map((j) => pad2(j.no));
  if (others.length) log(`ほかに取り込み前の依頼: ${others.join(', ')}`);
  log(`依頼: ${file}`);
  if (fresh.length || others.length) log('次: 各依頼を Codex の image_gen で生成し（prompt はプロンプトのファイルをそのまま、referenced_image_paths は依頼のとおり）、deck.mjs ingest <deck.json> <No> <画像> ... で取り込む');
  console.log(file);
}

// Codex の内蔵画像生成に渡す依頼を書き出す。内容が変わっていない枚は入れない
// 生成の依頼を作る（jobs と gen で共通）。内容が変わっていない枚は入れない
function generationJobs({ built, buildDir, state, only, force }) {
  const jobs = [];
  const apiGen = genSettings({}); // API の本番設定で作った枚も、内容が同じなら作り直さない
  built.forEach((b, i) => {
    const no = i + 1;
    if (only && !only.has(no)) return;
    const hash = hashOf(b, EXTERNAL_GEN);
    const prev = state.slides[no];
    if (!force && isCurrent(prev?.hash, [hash, hashOf(b, apiGen)]) && existsSync(prev.raw)) return;
    const prompt = externalPrompt(b.prompt);
    const promptFile = writePrompt(buildDir, pad2(no), prompt);
    jobs.push({ no, kind: 'generate', layout: b.layout, hash, promptFile, referenced_image_paths: referenceImages(b), prompt, candidates: [] });
  });
  return jobs;
}

async function cmdJobs(pos, flags) {
  const { deck, dir, buildDir, theme } = await loadDeck(pos[0]);
  stopOnDeckErrors(deck, theme, { dir, buildDir, flags });
  await preflight(THEME);
  const built = buildAll(deck);
  const only = parseOnly(flags.only, built.length);
  const jobs = generationJobs({ built, buildDir, state: loadState(buildDir), only, force: flags.force });
  const saved = addJobs(buildDir, pos[0], jobs);
  const targets = only ? only.size : built.length;
  log(`テーマ: ${THEME.id} ／ 生成の依頼: ${jobs.length} 枚（変更なしで再利用: ${targets - jobs.length} 枚）`);
  printJobs(saved, jobs);
}

async function cmdEditJob(pos) {
  const { deck, buildDir } = await loadDeck(pos[0]);
  const { no, instruction, e } = editTarget(deck, buildDir, pos, 'edit-job');
  const prompt = externalPrompt(editPrompt(instruction));
  const promptFile = writePrompt(buildDir, `${pad2(no)}-edit`, prompt);
  const job = { no, kind: 'edit', layout: e.layout, hash: e.hash, instruction, promptFile, referenced_image_paths: [e.raw], prompt, candidates: [] };
  const saved = addJobs(buildDir, pos[0], [job]);
  log(`${pad2(no)} の編集の依頼: ${instruction}`);
  printJobs(saved, [job]);
}

function adoptedEntry({ job, e, b, adopted }) {
  if (job.kind === 'edit') return { ...e, raw: adopted.raw, qa: adopted.qa, history: existing([...(e.history || []), adopted.raw]) };
  return { hash: job.hash, layout: b.layout, raw: adopted.raw, qa: adopted.qa, history: existing(historyAfter(e?.history, job.candidates, adopted.raw)), model: EXTERNAL_ENGINE };
}

// 生成された画像を 1 枚取り込む: 確かめる → build/raw へ写す → 照合 → 採る版を決めて state.json と jobs.json に記録
async function ingestOne({ no, image, data, built, state, buildDir, ocr, auto = false }) {
  const { jobs } = data;
  const job = jobs.find((j) => j.no === no);
  if (!job) throw new Error(`jobs.json に ${no} 枚目の依頼がありません（依頼: ${jobs.map((j) => j.no).join(', ') || 'なし'}）`);
  const src = resolve(image);
  if (!existsSync(src)) throw new Error(`画像が見つかりません: ${src}`);
  const b = built[no - 1];
  if (job.kind === 'generate' && hashOf(b, EXTERNAL_GEN) !== job.hash) throw new Error('deck.json が jobs の後で変わりました。deck.mjs jobs をやり直してください');
  const e = state.slides[no];
  if (job.kind === 'edit' && (!e || editSourceChanged(job, e))) throw new Error('編集の依頼の後で、元の版が変わりました（引き直し・revert・deck.json の変更）。edit-job をやり直してください');
  const size = await imageSize(src);
  if (!checkAspect(size, parseSize(THEME.canvas.final)).ok) throw new Error(`画像が 16:9 ではありません（${size.w}×${size.h}）。同じ依頼でもう一度生成してください`);
  const tag = job.kind === 'edit' ? 'fix' : job.candidates.length ? `${job.hash}-b` : job.hash;
  const raw = await importImage(src, rawPath(buildDir, no, job.layout, tag));
  const next = { raw, qa: await safeQa(ocr, raw, b) };
  const current = e && job.candidates.includes(e.raw) && existsSync(e.raw) ? { raw: e.raw, qa: e.qa } : null;
  const adopted = pickCandidate(job, current, next, better);
  state.slides[no] = adoptedEntry({ job, e, b, adopted });
  job.candidates.push(raw);
  saveState(buildDir, state);
  saveJobs(buildDir, data);
  log(`  ${pad2(no)} 取り込み → ${next.qa.status}（文字 ${next.qa.score}）${adopted !== next ? `。前の候補の方が良いので採用: ${basename(adopted.raw)}` : ''}`);
  next.qa.issues.forEach((i) => log(`     - ${i}`));
  const retry = nextStep(job, next.qa.status) === 'retry';
  if (retry && !auto) log(`  ${pad2(no)} 文字が合いません。同じ依頼（${job.promptFile}）でもう 1 回だけ生成して ingest してください（良い方を自動で採用）`);
  return { status: next.qa.status, retry };
}

async function cmdIngest(pos) {
  const { deck, buildDir } = await loadDeck(pos[0]);
  const built = buildAll(deck);
  const pairs = parseIngestPairs(pos.slice(1), built.length);
  const data = loadJobs(buildDir);
  const state = loadState(buildDir);
  const ocr = await ensureOcr();
  const failed = [];
  for (const { no, image } of pairs) {
    try {
      await ingestOne({ no, image, data, built, state, buildDir, ocr });
    } catch (err) {
      failed.push(no);
      log(`  ${pad2(no)} 取り込めません: ${err.message}`);
    }
  }
  if (failed.length === pairs.length) {
    process.exitCode = 1;
    return;
  }
  const out = await writeOutputs({ deck, built, state, buildDir });
  const nos = new Set(pairs.map((p) => p.no));
  log('\n結果:');
  printRows(out.rows.filter((r) => nos.has(r.index)));
  log('\n仕上がり（ロゴとページ番号入り。image_gen が表示した画像はロゴを重ねる前のもの）:');
  [...nos].sort((a, b) => a - b).forEach((no) => state.slides[no]?.final && log(`  ${pad2(no)} ${state.slides[no].final}`));
  log('');
  printPaths(out);
  const rest = pendingJobs(data.jobs).map((j) => pad2(j.no));
  log(rest.length ? `まだ取り込んでいない依頼: ${rest.join(', ')}` : '依頼はすべて取り込みました');
  if (failed.length) process.exitCode = 1;
}

// 使える codex を探す（生成を始めてから全枚失敗するのを避ける）。返すのは { command, version }
function ensureCodex() {
  const tried = codexCandidates();
  for (const command of tried) {
    const run = codexSpawn(command, ['--version']);
    const r = spawnSync(run.file, run.args, { encoding: 'utf8', shell: run.shell, windowsHide: true });
    if (!r.error && r.status === 0) return { command, version: r.stdout.trim() };
  }
  throw new Error(`codex が見つかりません（試した場所: ${tried.join('、')}）。Codex CLI を入れるか、環境変数 AI_SLIDE_CODEX に codex の場所を入れてください。` +
    ' Codex のサンドボックスの中では子の codex が通信できないので、gen は権限の昇格で実行する');
}

// 依頼を別々の codex exec で同時に生成し、できた順に取り込む（照合・仕上げは 1 枚ずつ）。
// 文字が合わない枚は 1 回だけ自動で作り直す（--no-retry で止める）。利用枠・混雑のエラーが出たら残りは始めない
async function cmdGen(pos, flags, { enforceShape = true } = {}) {
  const { deck, dir, buildDir, theme } = await loadDeck(pos[0]);
  if (enforceShape) stopOnDeckErrors(deck, theme, { dir, buildDir, flags });
  await preflight(THEME);
  const built = buildAll(deck);
  const only = parseOnly(flags.only, built.length);
  const workers = parseConcurrency(flags.workers ?? flags.concurrency, DEFAULT_WORKERS);
  const { command, version } = ensureCodex();
  addJobs(buildDir, pos[0], generationJobs({ built, buildDir, state: loadState(buildDir), only, force: flags.force }));
  const data = loadJobs(buildDir);
  const queue = pendingJobs(data.jobs).filter((j) => !only || only.has(j.no));
  if (queue.length === 0) {
    log('生成する依頼はありません（内容が変わっていない枚は再利用しています。作り直すなら --force）');
    return;
  }
  const state = loadState(buildDir);
  const ocr = await ensureOcr();
  const workDir = resolve(buildDir, 'codex');
  log(`テーマ: ${THEME.id} ／ 生成: ${queue.length} 枚 ／ ${version} を同時 ${Math.min(workers, queue.length)} 本`);
  const t0 = Date.now();
  const done = new Set();
  const failed = new Map();
  let stopped = null;
  let ingesting = Promise.resolve();
  const ingest = (no, image) => (ingesting = ingesting.then(() => ingestOne({ no, image, data, built, state, buildDir, ocr, auto: true })));

  const runOne = async (job) => {
    try {
      const r = await runCodexJob({ job, cwd: buildDir, workDir, command });
      log(`  ${pad2(job.no)} 生成 ${r.seconds.toFixed(0)} 秒`);
      const res = await ingest(job.no, r.path);
      if (res.retry && !flags['no-retry']) {
        log(`  ${pad2(job.no)} 文字が合わないので、もう 1 回だけ生成します`);
        queue.push(job);
      } else done.add(job.no);
    } catch (err) {
      failed.set(job.no, err.message);
      log(`  ${pad2(job.no)} 失敗: ${err.message}`);
      if (err.fatal && !stopped) {
        stopped = err;
        log('  利用枠の上限か混雑のため、残りの依頼は始めません。時間をおいて gen をやり直すか、--workers を減らしてください');
      }
    }
  };
  await new Promise((finish) => {
    let active = 0;
    const startMore = () => {
      while (!stopped && active < workers && queue.length) {
        const job = queue.shift();
        active++;
        runOne(job).finally(() => { active--; startMore(); });
      }
      if (active === 0 && (stopped || queue.length === 0)) finish();
    };
    startMore();
  });
  await ingesting;
  const out = await writeOutputs({ deck, built, state, buildDir });
  const nos = new Set([...done, ...failed.keys()]);
  log(`\n結果（${((Date.now() - t0) / 1000).toFixed(0)} 秒）:`);
  printRows(out.rows.filter((r) => nos.has(r.index)));
  log('\n仕上がり（ロゴとページ番号入り）:');
  [...done].sort((a, b) => a - b).forEach((no) => state.slides[no]?.final && log(`  ${pad2(no)} ${state.slides[no].final}`));
  log('');
  printPaths(out);
  const rest = pendingJobs(loadJobs(buildDir).jobs).map((j) => pad2(j.no));
  if (rest.length) log(`まだ生成できていない依頼: ${rest.join(', ')}（もう一度 gen を実行すると残りだけ生成します）`);
  if (failed.size) process.exitCode = 1;
}

// PDF のファイル名。Windows で使えない文字・予約名（CON・NUL など）・末尾の点を避ける
function safeName(s) {
  const name = String(s).replace(/[\\/:*?"<>|\s[\]%]+/g, '_').replace(/^[-.]+/, '').slice(0, 80).replace(/[. ]+$/, '') || 'slides';
  return /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name) ? `${name}_` : name;
}

// 型が返すリンク（built.links）を、ページのリンク注釈にする。位置の分からないリンクは生成した画像の文字から探し、
// それでも見つからなければ最後に「リンク一覧」のページを足して載せる
async function pdfLinks({ built, state, buildDir }) {
  const read = async (raw) => ocrImage(await ensureOcr(), raw);
  const { perPage, missing, warnings } = await resolveDeckLinks({ built, state, read });
  warnings.forEach((w) => log(`  ${w}`));
  const placed = perPage.reduce((n, l) => n + l.length, 0);
  if (placed) log(`リンク: ${placed} 本をページに付けました`);
  if (missing.length) log(`リンク: ${missing.length} 本は位置が分からないので、最後の「リンク一覧」のページに載せます（${missing.map((m) => `p.${pad2(m.page)} ${m.label}`).join('、')}）`);
  const listPages = await linkListPages({ entries: missing, dir: resolve(buildDir, 'pdf'), theme: THEME });
  return { perPage, listPages };
}

async function cmdPdf(pos, flags) {
  const { deck, dir, buildDir } = await loadDeck(pos[0]);
  const built = buildAll(deck);
  const state = loadState(buildDir);
  const missing = built.map((_, i) => i + 1).filter((no) => !state.slides[no] || !existsSync(state.slides[no].raw));
  if (missing.length) throw new Error(`未生成の枚があります: ${missing.join(', ')}。先に build してください`);
  const { rows } = await writeOutputs({ deck, built, state, buildDir });
  const bad = rows.filter((r) => r.status === 'fail' || r.status === 'warn');
  if (bad.length && !flags['allow-issues']) {
    printRows(bad);
    throw new Error('要確認・不一致の枚があります。直すか、目で確かめて問題なければ --allow-issues を付けてください');
  }
  const links = await pdfLinks({ built, state, buildDir });
  const pages = [];
  for (const no of built.map((_, i) => i + 1)) pages.push({ jpg: await toPdfJpeg(state.slides[no].final, resolve(buildDir, 'pdf', `${pad2(no)}.jpg`)), links: links.perPage[no - 1] });
  pages.push(...links.listPages);
  const out = resolve(flags.out || resolve(dir, `${safeName(deck.title)}.pdf`));
  await makePdf(pages, out, { title: deck.title, author: deck.author || THEME.name });
  const mb = (statSync(out).size / 1024 / 1024).toFixed(1);
  log(`PDF: ${out}（${pages.length} ページ、${mb} MB）`);
  console.log(out);
}

const MIN_NODE_MAJOR = 18;

// 動かすのに要るもの（Node・sharp・pdf-lib・文字認識）がそろっているかを確かめる。資料は要らない
async function cmdDoctor() {
  const checks = [['Node', async () => {
    if (Number(process.versions.node.split('.')[0]) < MIN_NODE_MAJOR) throw new Error(`${process.version}（${MIN_NODE_MAJOR} 以上が必要）`);
    return `${process.version}（${process.execPath}）`;
  }]];
  for (const name of ['sharp', 'pdf-lib']) checks.push([name, async () => (await loadModule(name), '読み込めました')]);
  checks.push(['文字認識', async () => `${(await ensureOcr()).label} で日本語を読めます`]);
  for (const id of listThemes()) checks.push([`仕上げ（${id}）`, async () => (await preflight(await loadTheme(id)), 'ロゴとページ番号を重ねられます')]);
  let failed = 0;
  for (const [label, run] of checks) {
    try {
      log(`ok  ${label}: ${await run()}`);
    } catch (err) {
      failed++;
      log(`NG  ${label}: ${err.message}`);
    }
  }
  try {
    const { command, version } = ensureCodex();
    log(`ok  同時生成（gen）: ${version}（${command}）`);
  } catch {
    log('--  同時生成（gen）: codex が見つかりません。1 枚ずつ生成する手順（jobs → image_gen → ingest）で作れます');
  }
  log(failed ? `\n${failed} 件の問題があります` : `\nすべて使えます（${process.platform} ${arch()}）`);
  if (failed) process.exitCode = 1;
}

const HELP = `ai-slide-gen — 営業資料のスライドを画像生成して PDF にする

  node deck.mjs check <deck.json> [--prompts]      構成・文字量を点検し、生成の手段と概算費用を出す（API を使わない）
  node deck.mjs build <deck.json> [options]        生成 → 仕上げ → 文字照合
      --only 1,3-5    指定した枚だけ  --force  内容が同じでも作り直す
      --concurrency N  同時生成数（既定 4）  --no-retry
      OpenAI のモデル（既定）は Codex の image_gen を並列で使う（gen と同じ。ChatGPT の利用枠、API キー不要）
      --via gateway   API（Vercel AI Gateway）で作る  --draft  下書き（flare・1536x864。API のときだけ効く）
  node deck.mjs fix <deck.json> <No> "<指示>"     生成済みの 1 枚を部分的に直す（既定は Codex。--via gateway で sunburst の API）
  node deck.mjs revert <deck.json> <No>            fix や --force の前の版に戻す
  node deck.mjs qa <deck.json>                     文字照合と報告書だけやり直す（API を使わない）
  node deck.mjs pdf <deck.json> [--out x.pdf] [--allow-issues]   PDF にまとめる

Codex の内蔵画像生成（image_gen）を直接扱うとき（build・fix も OpenAI のモデルなら中で gen を使う）:
  node deck.mjs jobs <deck.json> [--only 1,3-5] [--force]   生成の依頼を build/jobs.json と build/prompts/ に書き出す
  node deck.mjs edit-job <deck.json> <No> "<指示>"        生成済みの 1 枚を直す依頼を書き出す（今の版を参照画像にする）
  node deck.mjs ingest <deck.json> <No> <画像> [<No> <画像> ...]   生成された画像を取り込み、仕上げ・照合する
  node deck.mjs gen <deck.json> [--only 1,3-5] [--force] [--workers 4] [--no-retry]
                  依頼を別々の codex exec で同時に生成し、できた順に取り込む（ChatGPT の利用枠を使う。API キー不要）

  node deck.mjs doctor                             動かすのに要るもの（Node・sharp・pdf-lib・文字認識）がそろっているか確かめる
`;

const commands = { check: cmdCheck, build: cmdBuild, fix: cmdFix, revert: cmdRevert, qa: cmdQa, pdf: cmdPdf, jobs: cmdJobs, 'edit-job': cmdEditJob, ingest: cmdIngest, gen: cmdGen, doctor: cmdDoctor };
const [, , sub, ...rest] = process.argv;
try {
  if (!commands[sub]) {
    console.log(HELP);
    process.exit(sub && !['help', '--help', '-h'].includes(sub) ? 1 : 0);
  }
  const { pos, flags } = parseArgs(rest);
  await commands[sub](pos, flags);
} catch (err) {
  log(`✗ ${err.message}`);
  process.exitCode = 1;
}
