// puppeteer・Chrome・ffmpeg の場所を探し、build した HTML を撮影用（?capture=1）で開く。check・render・same-frame・narrate-mix・doctor が使う。
// Chrome は PUPPETEER_EXECUTABLE_PATH → CHROME_PATH → Mac の標準の場所（/Applications・~/Applications の Google Chrome）の順に探し、
// どこにも無ければ puppeteer に同梱の Chrome に任せる（findChrome）。
// なぜ標準の場所を先に見るか: puppeteer に同梱の Chrome for Testing は、入れた時期で版が違い、字の縁などの絵が少し変わる。
// 作った人の Mac も標準の場所の Google Chrome で撮っているので、同じ Chrome を使うと同じ絵になる（scripts/doctor.mjs で確かめる）
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { locateTool } from './voice-tools.mjs';

export const MAC_CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PUPPETEER_ESM = join('puppeteer', 'lib', 'esm', 'puppeteer', 'puppeteer.js');
const NPM_TIMEOUT_MS = 10000; // npm root -g の待ちの上限

// 使う Chrome の場所と、どこで見つけたか。{ path, from } か null（null のときは puppeteer に同梱の Chrome）
export function findChrome({ env = process.env, exists = existsSync, home = homedir() } = {}) {
  for (const name of ['PUPPETEER_EXECUTABLE_PATH', 'CHROME_PATH']) if (env[name]) return { path: env[name], from: name };
  const path = [MAC_CHROME, join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome')].find(p => exists(p));
  return path ? { path, from: 'Mac の標準の場所' } : null;
}

// puppeteer.launch に渡す値。見つけた Chrome を executablePath に入れる（元の値は書き換えない）
export function launchOptions(opts = {}, where = {}) {
  const chrome = findChrome(where);
  return chrome ? { ...opts, executablePath: chrome.path } : opts;
}

// npm のグローバルの置き場所（nvm などで人ごとに違う）。npm が無ければ null
function npmGlobalRoot() {
  try {
    return execFileSync('npm', ['root', '-g'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: NPM_TIMEOUT_MS }).trim() || null;
  } catch {
    return null;
  }
}

// puppeteer を探す順（npm root -g は、ほかで見つからないときだけ動かす）
export function puppeteerCandidates({ env = process.env, home = homedir(), npmRoot = null } = {}) {
  return [
    env.PUPPETEER_PATH,
    'puppeteer',
    `${home}/.npm-global/lib/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js`,
    `${home}/.npm-global/lib/node_modules/@mermaid-js/mermaid-cli/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js`,
    '/opt/homebrew/lib/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js',
    '/usr/local/lib/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js',
    npmRoot && join(npmRoot, PUPPETEER_ESM),
  ].filter(Boolean);
}

async function tryImport(candidates, tried) {
  for (const c of candidates) {
    const isPath = c.startsWith('/');
    if (isPath && !existsSync(c)) continue;
    try {
      const m = await import(isPath ? pathToFileURL(c).href : c);
      return { mod: m.default || m, from: c };
    } catch (e) {
      tried.push(`${c}: ${e.message.split('\n')[0]}`);
    }
  }
  return null;
}

// puppeteer を読み込む。loadPuppeteerFrom は見つけた場所も返す（doctor が出す）
export async function loadPuppeteerFrom() {
  const tried = [];
  let found = await tryImport(puppeteerCandidates(), tried);
  if (!found) {
    const npmRoot = npmGlobalRoot();
    if (npmRoot) found = await tryImport([join(npmRoot, PUPPETEER_ESM)], tried);
  }
  if (found) return found;
  throw new Error(['puppeteer が見つからない。`npm i -g puppeteer` するか、PUPPETEER_PATH=<puppeteer.js の絶対パス> を指定する', ...tried].join('\n  '));
}
export const loadPuppeteer = async () => (await loadPuppeteerFrom()).mod;

// ffmpeg・ffprobe は声の道具（voice-tools.mjs）と同じ探し方: TE_FFMPEG・TE_FFPROBE → /opt/homebrew/bin → /usr/local/bin → PATH。
// render・narrate-mix・doctor が同じ ffmpeg を使うように
export const ffmpegPath = (env = process.env) => locateTool('ffmpeg', env) ?? 'ffmpeg';
export const ffprobePath = (env = process.env) => locateTool('ffprobe', env) ?? 'ffprobe';

// 1920×1080・倍率 1 で開く。ページのエラーとコンソールのエラーを errors に集める。
// 環境変数 TE_CHROME_ARGS に Chrome の引数を空白区切りで入れられる（描画の揺れの切り分け用。ふだんは要らない）
export async function openPage(puppeteer, file, { speed = 1, scale = 1, width = 1920, height = 1080 } = {}) {
  const args = (process.env.TE_CHROME_ARGS || '').split(' ').filter(Boolean);
  if (!existsSync(file)) throw new Error(`${file} が無い（先に build.mjs で作る）`);
  let browser;
  try {
    browser = await puppeteer.launch(launchOptions({ headless: true, args, defaultViewport: { width, height, deviceScaleFactor: scale } }));
  } catch (e) {
    throw new Error(`Chrome を起動できない: ${e.message.split('\n')[0]}\n  Google Chrome を入れるか、PUPPETEER_EXECUTABLE_PATH に Chrome の場所を入れる（mac の標準: "${MAC_CHROME}"）`);
  }
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${pathToFileURL(file).href}?capture=1&speed=${speed}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return { browser, page, errors };
}
