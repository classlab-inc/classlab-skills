#!/usr/bin/env node
// 作った人と同じ動画・同じ声・同じ見た目になるかを確かめる（初めて使うとき・Mac や Chrome を替えたとき）。
//   node <skill>/scripts/doctor.mjs [--out <dir>] [--offline]
//   node <skill>/scripts/doctor.mjs --update-baseline     # engine を直して絵が変わったとき、基準の静止画を撮り直す（作る人だけ）
// 見るもの（値〈鍵・voiceId〉は出さない）:
//   1. Node（22 以上）・ffmpeg・ffprobe・puppeteer・Chrome（場所と版。基準を撮った版と比べる）
//   2. 声: 同梱の声（voices.json）か手元の設定か、手元の設定が同梱と同じ声か。ElevenLabs の鍵の有る無しと置き場所。
//      鍵があれば ElevenLabs に声を問い合わせ、category と使えるかを出す（--offline で問い合わせない）
//   3. 見本（examples/figures の 28 場面）を一時のフォルダで build → check（DOM の問題 0 件）
//   4. 字体: Chrome が実際に描いた字体（DevTools の CSS.getPlatformFontsForNode）を、基準（examples/baseline/meta.json の fonts）と比べる
//   5. 画素: 基準の静止画（examples/baseline/*.png）と、いま撮った同じ静止画を比べる。違えば、違う画素の割合・場所と、
//      差を明るくした画像（<out>/diff-<名前>.png）を出す
// 判定: ok（同じに出る）・--（注意）・NG（同じに出ない・動かない）。NG が 1 つでもあれば終了コード 1
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { release, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { SKILL } from './lib/engine-files.mjs';
import { loadPuppeteerFrom, findChrome, launchOptions, openPage } from './lib/browser.mjs';
import { locateTool, toolProblems } from './lib/voice-tools.mjs';
import { readVoices, sameVoice, userVoicesFile, BUNDLED_VOICES } from './lib/voice-presets.mjs';
import { findKey } from './lib/voice-key.mjs';
import { checkNode, comparePixels, pixelVerdict, fontVerdict, chromeNote, domResult, voiceVerdict, decodeRgb, summarize } from './lib/doctor-lib.mjs';

const { values: opts } = parseArgs({ options: { out: { type: 'string' }, offline: { type: 'boolean' }, 'update-baseline': { type: 'boolean' } } });
const BASE_DIR = join(SKILL, 'examples', 'baseline');
const META_FILE = join(BASE_DIR, 'meta.json');
const DEFAULT_SHOTS = ['01-05.png', '07-05.png', '22-05.png', '27-05.png'];
const VOICE_TIMEOUT_MS = 15000;
const CHILD_TIMEOUT_MS = 5 * 60 * 1000; // build・check の待ちの上限（作った人の Mac で 2 つ合わせて約 12 秒）
const MARK = { ok: 'ok', note: '--', ng: 'NG' };
const results = [];
const add = (level, label, text) => { results.push({ level, label, text }); console.log(`${MARK[level]}  ${label}: ${text}`); };
const meta = existsSync(META_FILE) ? JSON.parse(readFileSync(META_FILE, 'utf8')) : { shots: DEFAULT_SHOTS, fonts: [], chrome: '' };
const out = resolve(opts.out || mkdtempSync(join(tmpdir(), 'te-doctor-')));
mkdirSync(out, { recursive: true });

function checkTools() {
  const node = checkNode();
  add(node.ok ? 'ok' : 'ng', 'Node', node.text);
  const problems = toolProblems(['ffmpeg', 'ffprobe']);
  for (const name of ['ffmpeg', 'ffprobe']) {
    const problem = problems.find(p => p.startsWith(name));
    if (problem) { add('ng', name, problem); continue; }
    const path = locateTool(name);
    const version = execFileSync(path, ['-version'], { encoding: 'utf8' }).split('\n')[0];
    add('ok', name, `${version}（${path}）`);
  }
  return problems.length === 0;
}

async function checkBrowser() {
  let puppeteer;
  try {
    const found = await loadPuppeteerFrom();
    puppeteer = found.mod;
    add('ok', 'puppeteer', found.from);
  } catch (e) {
    add('ng', 'puppeteer', e.message.split('\n')[0]);
    return null;
  }
  const chrome = findChrome();
  try {
    const browser = await puppeteer.launch(launchOptions({ headless: true }));
    let version;
    try { version = await browser.version(); } finally { await browser.close(); }
    const where = chrome ? `${chrome.path}（${chrome.from}）` : 'puppeteer に同梱の Chrome（Mac の標準の場所に Google Chrome が無い）';
    const note = chromeNote(meta.chrome, version) || (chrome ? '' : '基準は Mac の標準の場所の Google Chrome で撮った');
    add(note ? 'note' : 'ok', 'Chrome', `${version}・${where}${note ? `。${note}` : ''}`);
    return { puppeteer, version };
  } catch (e) {
    add('ng', 'Chrome', `起動できない: ${e.message.split('\n')[0]}。Google Chrome を入れるか、PUPPETEER_EXECUTABLE_PATH に場所を入れる`);
    return null;
  }
}

async function askVoice(voiceId, key) {
  try {
    const res = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(voiceId)}`, {
      headers: { 'xi-api-key': key }, redirect: 'error', signal: AbortSignal.timeout(VOICE_TIMEOUT_MS),
    });
    const body = await res.json().catch(() => ({}));
    return { status: res.status, category: body.category, detail: body.detail?.status };
  } catch (e) {
    return { status: `送れない（${e.name}）`, category: undefined }; // 例外の文には鍵が入ることがあるので、名前だけ
  }
}

async function checkVoices() {
  const bundled = JSON.parse(readFileSync(BUNDLED_VOICES, 'utf8'));
  let voices;
  try {
    voices = readVoices({ user: userVoicesFile() });
  } catch (e) {
    add('ng', '声の設定', e.message);
    return;
  }
  const key = findKey();
  if (key) add('ok', 'ElevenLabs の鍵', `有る（${key.where}。値は出さない）`);
  else add('note', 'ElevenLabs の鍵', '無い。声なしの動画は作れる。声を作るときは voice.mjs が OS のダイアログで受け取り、キーチェーンに保存する');
  for (const [name, preset] of Object.entries(voices.presets)) {
    const asked = key && !opts.offline ? await askVoice(preset.voiceId, key.value) : { status: null };
    const v = voiceVerdict(name, { source: voices.sources[name], isSameAsBundled: sameVoice(bundled[name], preset), ...asked });
    add(v.level, '声', v.text);
  }
}

function run(script, args) {
  const r = spawnSync(process.execPath, [join(SKILL, 'scripts', script), ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: CHILD_TIMEOUT_MS });
  return { status: r.status ?? (r.error ? `${r.error.code || r.error.name}` : r.signal), stdout: r.stdout || '', stderr: r.stderr || '' };
}

// 見本を一時のフォルダに写して build → check。{ html, shots, isDomOk }（build に失敗したら null）。
// DOM の問題があっても静止画は撮れているので、字体と画素も比べて原因（字体の違いなど）を出す
function buildExample() {
  const work = join(out, 'figures');
  mkdirSync(work, { recursive: true });
  for (const f of ['explainer.json', 'scenes']) cpSync(join(SKILL, 'examples', 'figures', f), join(work, f), { recursive: true });
  const b = run('build.mjs', [work]);
  if (b.status !== 0) {
    add('ng', '見本の build', `終了コード ${b.status}: ${(b.stderr || b.stdout).trim().split('\n').slice(-3).join(' / ')}`);
    return null;
  }
  add('ok', '見本の build', `28 場面（${work}）`);
  const shots = join(out, 'shots');
  const c = run('check.mjs', [join(work, 'explainer.html'), '--out', shots]);
  const dom = domResult(c.status, c.stdout);
  add(dom.ok ? 'ok' : 'ng', '見本の check', dom.ok ? `${dom.text}（静止画 ${shots}）` : `${dom.text}。くわしくは node scripts/check.mjs ${join(work, 'explainer.html')}`);
  return { html: join(work, 'explainer.html'), shots, isDomOk: dom.ok };
}

// Chrome が実際に描いた字体の名前（字のある要素ごとに CSS.getPlatformFontsForNode）。各場面の最後のステップの姿で見る
async function usedFonts(puppeteer, html) {
  const { browser, page } = await openPage(puppeteer, html);
  try {
    const client = await page.createCDPSession();
    await client.send('DOM.enable');
    await client.send('CSS.enable');
    const times = await page.evaluate(() => window.__steps().map(sc => sc.steps.at(-1).end - 0.04));
    const families = new Set();
    for (const t of times) {
      await page.evaluate(t => {
        window.__seek(t);
        document.querySelectorAll('[data-doctor-text]').forEach(e => e.removeAttribute('data-doctor-text'));
        document.querySelectorAll('body *').forEach(e => {
          if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && e.getClientRects().length) e.setAttribute('data-doctor-text', '');
        });
      }, t);
      const { root } = await client.send('DOM.getDocument', { depth: -1 });
      const { nodeIds } = await client.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '[data-doctor-text]' });
      for (const nodeId of nodeIds) {
        const { fonts } = await client.send('CSS.getPlatformFontsForNode', { nodeId });
        fonts.forEach(f => families.add(f.familyName));
      }
    }
    return [...families].sort();
  } finally {
    await browser.close();
  }
}

// 基準と画素を比べる。違えば差を明るくした画像を書く
function comparePngs(shotsDir) {
  const tools = { ffmpeg: locateTool('ffmpeg'), ffprobe: locateTool('ffprobe') };
  for (const shot of meta.shots) {
    const mine = join(shotsDir, shot), base = join(BASE_DIR, shot);
    if (!existsSync(mine)) { add('ng', `画素 ${shot}`, `いま撮った静止画が無い（${mine}）`); continue; }
    const v = pixelVerdict(comparePixels(decodeRgb(mine, tools), decodeRgb(base, tools)));
    if (v.level !== 'different') { add('ok', `画素 ${shot}`, v.text); continue; }
    const diff = join(out, `diff-${shot}`);
    execFileSync(tools.ffmpeg, ['-v', 'error', '-y', '-i', mine, '-i', base, '-filter_complex', "blend=all_mode=difference,lutrgb=r='min(val*8,255)':g='min(val*8,255)':b='min(val*8,255)'", '-frames:v', '1', diff]);
    add('ng', `画素 ${shot}`, `${v.text}。差を明るくした画像: ${diff}・いま撮った静止画: ${mine}・基準: ${base}`);
  }
}

function updateBaseline(chromeVersion, fonts, shotsDir) {
  mkdirSync(BASE_DIR, { recursive: true });
  for (const shot of meta.shots) copyFileSync(join(shotsDir, shot), join(BASE_DIR, shot));
  const next = { chrome: chromeVersion, fonts, shots: meta.shots, platform: `${process.platform} ${release()}`, node: process.version, createdAt: new Date().toISOString().slice(0, 10) };
  writeFileSync(META_FILE, `${JSON.stringify(next, null, 2)}\n`);
  add('ok', '基準を撮り直した', `${meta.shots.join('・')} と meta.json（${BASE_DIR}）`);
}

async function main() {
  const isToolsOk = checkTools();
  const browser = await checkBrowser();
  await checkVoices();
  const example = browser ? buildExample() : null;
  if (!example) return;
  const fonts = await usedFonts(browser.puppeteer, example.html);
  if (opts['update-baseline']) {
    if (example.isDomOk) updateBaseline(browser.version, fonts, example.shots);
    else add('ng', '基準を撮り直す', '見本の check に DOM の問題があるので撮り直さない（先に直す）');
    return;
  }
  const fv = fontVerdict(meta.fonts, fonts);
  add(fv.ok ? 'ok' : 'ng', '字体', fv.text);
  if (isToolsOk) comparePngs(example.shots);
}

console.log(`tech-explainer doctor（出力: ${out}）`);
// 途中で思わぬ失敗があっても、NG として数えて終わりの 1 行を出す
try {
  await main();
} catch (e) {
  add('ng', '途中で止まった', e.message.split('\n')[0]);
}
const sum = summarize(results);
console.log(`\n${sum.text}`);
process.exitCode = sum.code;
