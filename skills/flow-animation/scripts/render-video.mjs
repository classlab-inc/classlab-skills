#!/usr/bin/env node
// 作った HTML を 1 コマずつ進めて撮り、mp4 にする。
// 使い方: node render-video.mjs <html> <出力.mp4> [秒=40] [fps=30] [速度=1]
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { loadPuppeteer, openPage, ffmpegPath } from './lib/browser.mjs';

const [file, out, sec = '40', fpsArg = '30', speedArg = '1'] = process.argv.slice(2);
if (!file || !out) {
  console.error('使い方: node render-video.mjs <html> <出力.mp4> [秒=40] [fps=30] [速度=1]');
  process.exit(2);
}
const fps = Number(fpsArg);
const speed = Number(speedArg);
const frames = Math.round(Number(sec) * fps);
const dir = mkdtempSync(join(tmpdir(), 'flow-frames-'));
mkdirSync(dirname(resolve(out)), { recursive: true });

const puppeteer = await loadPuppeteer();
const { browser, page, errors } = await openPage(puppeteer, resolve(file), { speed, scale: 1.5 });
try {
  for (let i = 0; i < frames; i++) {
    await page.evaluate(dt => window.__frame(dt), 1 / fps);
    await page.screenshot({ path: join(dir, `f${String(i).padStart(5, '0')}.jpg`), type: 'jpeg', quality: 88 });
  }
} finally {
  await browser.close();
}
if (errors.length) {
  console.error('ページのエラー:', errors.join('\n'));
  rmSync(dir, { recursive: true, force: true });
  process.exit(1);
}
execFileSync(ffmpegPath(), ['-loglevel', 'error', '-y', '-framerate', String(fps), '-i', join(dir, 'f%05d.jpg'),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', out]);
rmSync(dir, { recursive: true, force: true });
console.log('wrote', out, `${frames} frames (${sec}s @ ${fps}fps, x${speed})`);
