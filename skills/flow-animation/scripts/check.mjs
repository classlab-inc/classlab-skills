#!/usr/bin/env node
// 作った HTML をヘッドレスの Chrome で動かし、エラー・途中の静止画・列ごとの数値・出た字幕を確かめる。
// 使い方: node check.mjs <html> <出力の接頭辞> <撮る秒（カンマ区切り）> [--speed 1] [--fps 30]
//   例: node check.mjs flow.html captures/flow 5,20,40
//   → captures/flow-05s.png, flow-20s.png, flow-40s.png、要約の JSON は captures/flow-check.json
//   標準出力には人が読む要約（エラー・各時刻の数値・出た字幕の一覧）
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { loadPuppeteer, openPage } from './lib/browser.mjs';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const positional = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--')));
const [file, prefix, times] = positional;
if (!file || !prefix || !times) {
  console.error('使い方: node check.mjs <html> <出力の接頭辞> <撮る秒（カンマ区切り）> [--speed 1] [--fps 30]');
  process.exit(2);
}
const speed = Number(opt('speed', '1'));
const fps = Number(opt('fps', '30'));
const marks = times.split(',').map(Number).filter(n => Number.isFinite(n) && n >= 0).sort((a, b) => a - b);
if (!marks.length) { console.error('撮る秒が読めない'); process.exit(2); }
mkdirSync(dirname(resolve(prefix)), { recursive: true });

const puppeteer = await loadPuppeteer();
const { browser, page, errors } = await openPage(puppeteer, resolve(file), { speed });
const shots = [];
const captions = [];
try {
  const hasFrame = await page.evaluate(() => typeof window.__frame === 'function');
  if (!hasFrame) throw new Error('window.__frame が無い（テンプレートから作った HTML でないか、読み込みでエラー）');
  let lastKey = null;
  let elapsed = 0;
  for (const t of marks) {
    const frames = Math.round((t - elapsed) * fps);
    for (let i = 0; i < frames; i++) {
      const st = await page.evaluate(dt => { window.__frame(dt); const s = window.__state(); return { key: s.captionKey, text: s.caption }; }, 1 / fps);
      if (st.key !== lastKey) { captions.push({ key: st.key, at: Number((elapsed + (i + 1) / fps).toFixed(1)), text: st.text }); lastKey = st.key; }
    }
    elapsed = t;
    const path = `${prefix}-${String(t).padStart(2, '0')}s.png`;
    await page.screenshot({ path });
    const state = await page.evaluate(() => window.__state());
    shots.push({ at: t, path, ...state });
  }
} finally {
  await browser.close();
}

const summary = { file: resolve(file), speed, fps, errors, shots, captions };
writeFileSync(`${prefix}-check.json`, JSON.stringify(summary, null, 2));

console.log(`${resolve(file)}  (x${speed}, ${fps}fps)`);
console.log(errors.length ? `エラー ${errors.length} 件:\n  ${errors.join('\n  ')}` : 'エラー: なし');
for (const s of shots) {
  console.log(`\n[${s.at}s] ${s.path}`);
  for (const c of s.cols) console.log(`  ${c.id.padEnd(6)} 完了 ${c.done} 件・未処理 ${c.inbox} 件・画面 ${c.screens} 回・工数 ${c.effort} 秒（行き来 ${c.walk} 秒）・流れている情報 ${c.items}`);
  console.log(`  字幕: ${s.caption || '（なし）'}`);
}
console.log(`\n出た字幕（${captions.length} 本）:`);
for (const c of captions) console.log(`  ${String(c.at).padStart(5)}s ${c.key ?? '-'}: ${c.text}`);
if (errors.length) process.exit(1);
