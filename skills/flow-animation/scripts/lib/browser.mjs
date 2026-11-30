// puppeteer と ffmpeg の場所を探す（グローバル install・mermaid-cli 同梱のどちらでも動くように）
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { pathToFileURL } from 'node:url';

export async function loadPuppeteer() {
  const home = homedir();
  const candidates = [
    process.env.PUPPETEER_PATH,
    'puppeteer',
    `${home}/.npm-global/lib/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js`,
    `${home}/.npm-global/lib/node_modules/@mermaid-js/mermaid-cli/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js`,
    '/opt/homebrew/lib/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js',
    '/usr/local/lib/node_modules/puppeteer/lib/esm/puppeteer/puppeteer.js',
  ].filter(Boolean);
  const tried = [];
  for (const c of candidates) {
    const isPath = c.startsWith('/');
    if (isPath && !existsSync(c)) continue;
    try {
      const m = await import(isPath ? pathToFileURL(c).href : c);
      return m.default || m;
    } catch (e) {
      tried.push(`${c}: ${e.message.split('\n')[0]}`);
    }
  }
  throw new Error(['puppeteer が見つからない。`npm i -g puppeteer` するか、PUPPETEER_PATH=<puppeteer.js の絶対パス> を指定する', ...tried].join('\n  '));
}

export function ffmpegPath() {
  for (const p of ['/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg', '/usr/bin/ffmpeg']) if (existsSync(p)) return p;
  return 'ffmpeg';
}

export async function openPage(puppeteer, file, { speed = 1, scale = 2, width = 1280, height = 720 } = {}) {
  const browser = await puppeteer.launch({ headless: true, defaultViewport: { width, height, deviceScaleFactor: scale } });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${pathToFileURL(file).href}?capture=1&speed=${speed}`, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  return { browser, page, errors };
}
