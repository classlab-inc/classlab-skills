// algomaster.io のアニメーションを Play で再生し、アニメーションの枠だけを連続で撮って mp4 にする（読むだけ）
//   node reference-record.mjs <url> <出力.mp4> [最長の秒数 70]
// コマは OS の一時フォルダの新しいフォルダ（te-rec-*）に撮り、終わったら消す。出力の名前から作業のフォルダを作らない
// （.mp4 で終わらない名前を渡すと、出力の場所そのものを消していた）
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadPuppeteer, ffmpegPath, launchOptions } from './lib/browser.mjs';
const [url, out, maxSec = '70'] = process.argv.slice(2);
if (!url || !out || !/\.mp4$/.test(out)) {
  console.error('使い方: node reference-record.mjs <url> <出力.mp4> [最長の秒数]（出力は .mp4 で終わる名前）');
  process.exit(2);
}
const tmp = mkdtempSync(join(tmpdir(), 'te-rec-'));
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
const puppeteer = await loadPuppeteer();
const browser = await puppeteer.launch(launchOptions({ headless: true, defaultViewport: { width: 1600, height: 1000, deviceScaleFactor: 1 } }));
const page = await browser.newPage();
await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise(r => setTimeout(r, 3000));
// アニメーションの枠（Play ボタンの上の大きな枠）を探す
const clip = await page.evaluate(() => {
  const play = [...document.querySelectorAll('button')].find(b => (b.getAttribute('aria-label') || '') === 'Play');
  let el = play; for (let i = 0; i < 8 && el; i++) { el = el.parentElement; const r = el.getBoundingClientRect(); if (r.height > 500) return { x: r.x, y: r.y, width: r.width, height: r.height }; }
  return null;
});
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find(x => (x.getAttribute('aria-label') || '') === 'Play'); b && b.click(); });
const t0 = Date.now(); let n = 0;
while ((Date.now() - t0) / 1000 < +maxSec) {
  await page.screenshot({ path: `${tmp}/f${String(n).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 80, ...(clip ? { clip } : {}) });
  n++;
  const done = await page.evaluate(() => { const t = document.body.innerText.match(/(\d+) \/ (\d+)/); return t && t[1] === t[2]; });
  if (done && (Date.now() - t0) > 3000) { for (let k = 0; k < 15; k++) { await page.screenshot({ path: `${tmp}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 80, ...(clip ? { clip } : {}) }); } break; }
}
const sec = (Date.now() - t0) / 1000, fps = Math.max(1, Math.round(n / sec));
execFileSync(ffmpegPath(), ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', `${tmp}/f%05d.jpg`, '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-pix_fmt', 'yuv420p', out]);
writeFileSync(out.replace(/\.mp4$/, '.json'), JSON.stringify({ url, frames: n, seconds: sec, fps, clip }));
console.log(out, `${n} frames / ${sec.toFixed(1)}s / ${fps}fps`);
await browser.close();
