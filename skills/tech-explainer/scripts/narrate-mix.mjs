#!/usr/bin/env node
// 声（narration/*.mp3）を、組み立てた HTML の各ステップの始まりの時刻に置いて 1 本の音声（wav）にする。
// 声がステップより長いときは警告する（build で narration/timing.json を読んでステップを延ばしてから使う）。
// 章の扉は __steps() の扉の行（door: true・index 0）で、timing.json の step 0 の声を扉の頭（切り替えのあと）＋lead に置く。
//
//   node narrate-mix.mjs <作品>/<作品>.html [--out <作品>/captures/narration.wav] [--lead 0.3]
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { loadPuppeteer, ffmpegPath, launchOptions } from './lib/browser.mjs';

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : undefined; };
const html = resolve(args.find((a, i) => !a.startsWith('--') && !(i > 0 && args[i - 1].startsWith('--'))));
const dir = existsSync(join(dirname(html), 'narration')) ? dirname(html) : dirname(dirname(html));
const out = resolve(opt('out') || join(dir, 'captures', 'narration.wav'));
const lead = Number(opt('lead') ?? 0.3);

const timing = JSON.parse(readFileSync(join(dir, 'narration', 'timing.json'), 'utf8'));
const puppeteer = await loadPuppeteer();
const browser = await puppeteer.launch(launchOptions({ headless: true }));
const page = await browser.newPage();
await page.goto(`${pathToFileURL(html).href}?capture=1`, { waitUntil: 'load' });
const { layers, D } = await page.evaluate(() => ({ layers: window.__steps(), D: window.__duration() }));
await browser.close();

const clips = [];
const warn = [];
for (const L of layers) {
  const no = String(L.file || '').slice(0, 2);
  const rows = timing[no] || [];
  for (const s of L.steps) {
    const r = rows.find((x) => x.step === s.index);
    if (!r || !r.file) continue;
    const at = s.start + lead;
    clips.push({ file: join(dir, 'narration', r.file), at, sec: r.sec });
    if (lead + r.sec > s.dur + 0.05) warn.push(`${no}-${L.door ? '扉' : s.index}: 声 ${r.sec}s ＋${lead}s が${L.door ? '扉' : 'ステップ'} ${s.dur.toFixed(2)}s より長い`);
  }
}
if (!clips.length) throw new Error('置ける声がありません（narration/timing.json と場面の番号を確かめる）');

mkdirSync(dirname(out), { recursive: true });
const inputs = clips.flatMap((c) => ['-i', c.file]);
const delays = clips.map((c, i) => `[${i}:a]aresample=48000,adelay=${Math.round(c.at * 1000)}|${Math.round(c.at * 1000)}[a${i}]`).join(';');
const mix = `${clips.map((_, i) => `[a${i}]`).join('')}amix=inputs=${clips.length}:normalize=0:dropout_transition=0,apad,atrim=0:${D.toFixed(3)}[out]`;
execFileSync(ffmpegPath(), ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', `${delays};${mix}`, '-map', '[out]', '-ac', '2', '-ar', '48000', out]);
console.log(`${out}（声 ${clips.length} 本・全体 ${D.toFixed(1)} 秒）`);
if (warn.length) { console.log(`注意 ${warn.length} 件:`); warn.forEach((w) => console.log(`  ${w}`)); }
