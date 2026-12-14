#!/usr/bin/env node
// build した HTML を 1920×1080・30fps で 1 コマずつ進めて撮り、mp4（H.264・yuv420p）にする。--audio で音声を重ねる。
// コマは window.__frame(1/fps) で進める（時刻だけで決まるので、撮るのが遅くても動きはずれない）。JPEG を ffmpeg に直接流す。
// 使い方:
//   node <skill>/scripts/render.mjs <作品>/explainer.html                    # → <作品>/explainer.mp4
//   node <skill>/scripts/render.mjs <作品>/captures/scene-03.html --out /tmp/s03.mp4
//   node <skill>/scripts/render.mjs <作品>/explainer.html --scene 01         # その HTML のうち場面 01 だけ
//   node <skill>/scripts/render.mjs <html> --audio voice.wav                 # 映像に音声（wav・mp3 など）を重ねる（AAC 192kbps）
//   --fps 30（既定）
// 音声は映像の頭から重ねる。長さは映像に合わせる（音声が長ければ映像の終わりで切り、短ければ残りは無音）。長さが 0.5 秒以上違えば注意を出す。
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { loadPuppeteer, openPage, ffmpegPath, ffprobePath } from './lib/browser.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--scene', '--out', '--fps', '--audio'].includes(argv[i - 1])));
const file = resolve(positional[0] || 'explainer.html');
const sceneArg = opt('scene');
const fps = Number(opt('fps') || 30);
const audio = opt('audio') ? resolve(opt('audio')) : null;
const base = file.replace(/\.html?$/i, '');
const out = resolve(opt('out') || `${base}${sceneArg ? `-${sceneArg.split(',').map(s => s.padStart(2, '0')).join('-')}` : ''}.mp4`);
if (!(fps > 0)) { console.error('--fps は正の数'); process.exit(2); }
if (!existsSync(file)) { console.error(`${file} が無い（先に build.mjs で作る）`); process.exit(2); }
if (audio && !existsSync(audio)) { console.error(`音声 ${audio} が無い`); process.exit(2); }
mkdirSync(dirname(out), { recursive: true });
const videoOut = audio ? `${out.replace(/\.mp4$/i, '')}.video-only.mp4` : out; // 音声を重ねる前の映像（out とは必ず別の名前）

function startFfmpeg(path) {
  const args = ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-color_range', 'tv',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-r', String(fps), '-movflags', '+faststart', path];
  const ff = spawn(ffmpegPath(), args, { stdio: ['pipe', 'inherit', 'inherit'] });
  ff.stdin.on('error', () => {}); // ffmpeg が先に落ちたときの書き込みエラーは、下の done の失敗として扱う
  const done = new Promise((res, rej) => {
    ff.on('error', e => rej(new Error(`ffmpeg を起動できない（${ffmpegPath()}）: ${e.message}`)));
    ff.on('close', code => (code === 0 ? res() : rej(new Error(`ffmpeg が終了コード ${code} で止まった`))));
  });
  const write = (buf) => new Promise((res, rej) => { ff.stdin.write(buf, e => (e ? rej(e) : res())); });
  return { ff, done, write };
}
function mediaSeconds(path) {
  try {
    return Number(execFileSync(ffprobePath(), ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path], { encoding: 'utf8' }).trim());
  } catch (e) {
    console.warn(`注意: ffprobe で ${path} の長さを読めない（${e.message.split('\n')[0]}）`);
    return NaN;
  }
}
// 映像（そのまま）と音声（AAC）を 1 つの mp4 にする。長さは映像に合わせる
function muxAudio(video, sound, dest, seconds) {
  execFileSync(ffmpegPath(), ['-loglevel', 'error', '-y', '-i', video, '-i', sound, '-map', '0:v:0', '-map', '1:a:0',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-t', seconds.toFixed(3), '-movflags', '+faststart', dest], { stdio: ['ignore', 'inherit', 'inherit'] });
}

const puppeteer = await loadPuppeteer();
const { browser, page, errors } = await openPage(puppeteer, file, { width: 1920, height: 1080, scale: 1 });
const started = Date.now();
let frames = 0;
const ffmpeg = startFfmpeg(videoOut);
try {
  if (sceneArg) {
    await page.goto(`${pathToFileURL(file).href}?capture=1&speed=1&scene=${encodeURIComponent(sceneArg)}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  }
  const ok = await page.evaluate(() => typeof window.__frame === 'function');
  if (!ok) throw new Error('window.__frame が無い（engine が動いていないか、読み込みでエラー）');
  const duration = await page.evaluate(() => window.__duration());
  if (!(duration > 0)) throw new Error('長さが 0 秒（場面が無いか ?scene の指定が違う）');
  frames = Math.round(duration * fps);
  let lastPct = -1;
  for (let i = 0; i < frames; i++) {
    await page.evaluate((first, dt) => (first ? window.__seek(0) : window.__frame(dt)), i === 0, 1 / fps);
    const buf = await page.screenshot({ type: 'jpeg', quality: 92, optimizeForSpeed: true });
    await ffmpeg.write(buf);
    const pct = Math.floor((i + 1) / frames * 10) * 10;
    if (pct !== lastPct) { process.stdout.write(`\r  ${pct}%（${i + 1} / ${frames} コマ）`); lastPct = pct; }
  }
  process.stdout.write('\n');
} catch (e) {
  ffmpeg.ff.stdin.destroy();
  ffmpeg.ff.kill('SIGKILL');
  await browser.close();
  console.error(`止まった: ${e.message}`);
  process.exit(1);
}
await browser.close();
ffmpeg.ff.stdin.end();
try { await ffmpeg.done; } catch (e) { console.error(`mp4 にできなかった: ${e.message}`); process.exit(1); }
if (errors.length) {
  console.error(`ページのエラー ${errors.length} 件:\n  ${errors.join('\n  ')}`);
  process.exit(1);
}
const seconds = frames / fps;
if (audio) {
  const a = mediaSeconds(audio);
  if (Number.isFinite(a) && Math.abs(a - seconds) >= 0.5) {
    console.warn(`注意: 音声 ${a.toFixed(2)} 秒・映像 ${seconds.toFixed(2)} 秒（${a > seconds ? '音声の終わりを切る' : '映像の終わりは無音'}）。ステップの dur を声に合わせる`);
  }
  try {
    muxAudio(videoOut, audio, out, seconds);
    unlinkSync(videoOut);
  } catch (e) {
    console.error(`音声を重ねられなかった: ${e.message.split('\n')[0]}（映像だけを ${relative(process.cwd(), videoOut)} に残した）`);
    process.exit(1);
  }
}
const sec = ((Date.now() - started) / 1000).toFixed(0);
console.log(`wrote ${relative(process.cwd(), out) || out}  ${frames} コマ（${seconds.toFixed(2)} 秒 @ ${fps}fps、1920×1080${audio ? '・音声つき' : ''}）撮影 ${sec} 秒`);
