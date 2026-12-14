#!/usr/bin/env node
// build した HTML をヘッドレスの Chrome（1920×1080）で開き、各ステップの終わりの時刻で静止画を撮る。
// 標準出力に、ページのエラー・場面ごとのステップ数と秒数・字幕の一覧・DOM の検査（engine/inspect.js。ノードの重なり、文字のはみ出し、
// バッジの重なり、線がノードやバッジを横切る、余白が足りない）を出す。エラーか DOM の問題があれば終了コード 1。
// 余白の目安は engine.js の MARGIN（字と枠 左右 16px・上下 10px／箱と箱 24px（厚みを含む）／囲む枠の内側 16px／
// 見出し・字幕・帯 24px／バッジ・札 8px／ステージの端を越えない）。
// 動きの途中も調べる: 各 move・pop・packet・reorder の 1/3 と 2/3（札のある線の packet は線の真ん中〈札の所〉を通る時刻も）、各ステップの切り替えの途中（頭＋0.12 秒）で、
// 重なり（ノード・バッジ・packet の札）だけを見る（静止画は撮らない）。章の扉は <場面>-00.png に撮る。
// 使い方:
//   node <skill>/scripts/check.mjs <作品>/explainer.html                # 全場面 → <作品>/check-explainer/<場面>-<ステップ>.png
//   node <skill>/scripts/check.mjs <作品>/captures/scene-03.html        # → <作品>/captures/check-scene-03/
//   node <skill>/scripts/check.mjs <作品>/explainer.html --scene 01 --out /tmp/c01/
// 撮る時刻は各ステップの終わりの 0.04 秒前（切り替えと動きが済んだ姿）。同じ場面の古い静止画は消してから撮る
// （消すのは前に check が書いた静止画だけ。書いた名前は --out の中の .check-shots.json に残す。scripts/lib/shots.mjs）。
// Chrome は Mac の標準の場所（/Applications の Google Chrome）を自動で使う。別の Chrome を使うときは PUPPETEER_EXECUTABLE_PATH に場所を入れる（lib/browser.mjs）。
import { mkdirSync } from 'node:fs';
import { basename, dirname, join, resolve, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadPuppeteer, openPage } from './lib/browser.mjs';
import { midTimes, EPS } from './lib/mid-times.mjs';
import { clearOldShots, saveShots } from './lib/shots.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--')));
const file = resolve(positional[0] || 'explainer.html');
const outDir = resolve(opt('out') || join(dirname(file), `check-${basename(file, '.html')}`));
const sceneArg = opt('scene');
// 動きの途中を調べる時刻は scripts/lib/mid-times.mjs（ステップの頭＋0.12 秒・move・pop・packet・reorder の 1/3 と 2/3・札のある線の packet が札を通る時刻）

mkdirSync(outDir, { recursive: true });
const puppeteer = await loadPuppeteer();
const { browser, page, errors } = await openPage(puppeteer, file, { width: 1920, height: 1080, scale: 1 });
const rel = (p) => relative(process.cwd(), p) || p;
const issues = [];
const shots = [];
let scenes = [];
let duration = 0;
let frameCheck = '';
let kept = null; // 消さずに残した、ほかの場面の静止画の名前（古い静止画を消したあとに決まる）
try {
  if (sceneArg) {
    await page.goto(`${pathToFileURL(file).href}?capture=1&speed=1&scene=${encodeURIComponent(sceneArg)}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  }
  const ok = await page.evaluate(() => typeof window.__seek === 'function' && typeof window.__steps === 'function');
  if (!ok) throw new Error('window.__seek / __steps が無い（engine が動いていないか、読み込みでエラー）');
  scenes = await page.evaluate(() => window.__steps());
  // イージングごとに、進みが 0.5（線の真ん中）になる動きの割合（engine の EASES を二分法で解く）
  const halfQ = await page.evaluate(() => {
    const { EASES, easeBy } = window.EP.lib, out = {};
    Object.keys(EASES).forEach(k => { let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (easeBy(k, m) < 0.5) lo = m; else hi = m; } out[k] = (lo + hi) / 2; });
    return out;
  });
  duration = await page.evaluate(() => window.__duration());
  if (!scenes.length) throw new Error('場面が 1 つも無い（?scene の指定を確かめる）');

  // __frame で進めたときに時刻が合うか（render.mjs と同じ進め方）
  const t = await page.evaluate(() => { window.__seek(0); for (let i = 0; i < 15; i++) window.__frame(1 / 30); return window.__state().t; });
  frameCheck = Math.abs(t - 0.5) < 1e-6 ? '__frame: 15 コマで 0.500 秒（正常）' : `__frame: 15 コマで ${t} 秒（0.5 秒のはず）`;
  if (Math.abs(t - 0.5) >= 1e-6) issues.push({ where: '全体', text: frameCheck });

  // 同じ場面の古い静止画を消す（扉と場面は同じ番号なので、撮る前にまとめて消す。前に check が書いたものだけ）
  kept = clearOldShots(outDir, new Set(scenes.map(sc => sc.key)));
  for (const sc of scenes) {
    for (const st of sc.steps) {
      const where = sc.door ? `${sc.key}-扉` : `${sc.key}-${st.index}`;
      const at = Math.max(st.start, st.end - EPS);
      const state = await page.evaluate(x => { window.__seek(x); return window.__state(); }, at);
      const path = join(outDir, `${sc.key}-${String(st.index).padStart(2, '0')}.png`);
      await page.screenshot({ path });
      const found = await page.evaluate(() => window.__inspect());
      found.forEach(text => issues.push({ where, text }));
      shots.push({ path, at, state });
      // 動きの途中（重なりだけ）。ステップの終わりにも出ている重なりは、二重に数えない
      const seen = new Set(found);
      for (const t of midTimes(st, halfQ)) {
        const mid = await page.evaluate(x => { window.__seek(x); return window.__inspect({ mid: true }); }, t);
        mid.forEach(text => {
          const plain = text.replace(/^動きの途中: /, '');
          if (seen.has(text) || seen.has(plain)) return;
          seen.add(text);
          issues.push({ where: `${where} @${t.toFixed(2)}s`, text });
        });
      }
    }
  }
} finally {
  await browser.close();
  // 書いた静止画の名前を残す（途中で止まっても、書いた分は次に消せるように）
  if (kept) saveShots(outDir, kept.concat(shots.map(s => basename(s.path))));
}

const fmt = (n) => n.toFixed(1);
console.log(`${rel(file)}（1920×1080${sceneArg ? `・場面 ${sceneArg}` : ''}）`);
console.log(errors.length ? `ページのエラー ${errors.length} 件:\n  ${errors.join('\n  ')}` : 'ページのエラー: なし');
console.log(frameCheck);
const nDoor = scenes.filter(sc => sc.door).length;
console.log(`\n全体 ${fmt(duration)} 秒・${scenes.length - nDoor} 場面${nDoor ? `・扉 ${nDoor}` : ''}・${scenes.filter(sc => !sc.door).reduce((a, s) => a + s.steps.length, 0)} ステップ`);
for (const sc of scenes) {
  const what = sc.door ? '扉        ' : `${String(sc.steps.length).padStart(2)} ステップ`;
  console.log(`  場面 ${sc.key}  ${what}  ${fmt(sc.end - sc.start).padStart(5)} 秒（${fmt(sc.start)}〜${fmt(sc.end)}。切り替えを含む）  ${sc.title}`);
}
console.log('\n字幕（扉は bridge）:');
for (const sc of scenes) {
  for (const st of sc.steps) {
    const cap = st.caption ? st.caption.replace(/\n/g, ' ／ ') : '（なし）';
    console.log(`  ${sc.key}-${sc.door ? '扉' : String(st.index).padStart(2, '0')}  ${fmt(st.start).padStart(5)}〜${fmt(st.end).padStart(5)}秒（${fmt(st.dur)}）  ${cap}`);
  }
}
console.log(`\n静止画 ${shots.length} 枚 → ${rel(outDir)}/`);
for (const s of shots) console.log(`  ${rel(s.path)}  @${s.at.toFixed(2)}s`);
if (issues.length) {
  const nMargin = issues.filter(i => i.text.startsWith('余白が足りない')).length;
  const nMid = issues.filter(i => i.text.startsWith('動きの途中')).length;
  console.log(`\nDOM の問題 ${issues.length} 件（うち 余白が足りない ${nMargin} 件・動きの途中の重なり ${nMid} 件・そのほか ${issues.length - nMargin - nMid} 件）:`);
  for (const i of issues) console.log(`  [${i.where}] ${i.text}`);
  // 場面ごとの数（「種類」は同じ文がステップをまたいで続くものを 1 つと数える）
  const kindOf = t => (t.startsWith('余白が足りない') ? 'margin' : t.startsWith('動きの途中') ? 'mid' : 'other');
  const per = new Map();
  issues.forEach(i => {
    const key = i.where.split('-')[0];
    if (!per.has(key)) per.set(key, { margin: [], mid: [], other: [] });
    per.get(key)[kindOf(i.text)].push(i.text);
  });
  console.log('\n場面ごと（件数／種類）:');
  for (const [key, v] of per) {
    const f = a => `${a.length}／${new Set(a).size}`;
    console.log(`  ${key}  余白 ${f(v.margin)}・動きの途中 ${f(v.mid)}・そのほか ${f(v.other)}`);
  }
} else {
  console.log('\nDOM の問題: なし（ノードの重なり・文字のはみ出し・バッジの重なり・線の横切り・余白・動きの途中の重なり）');
}
if (errors.length || issues.length) process.exit(1);
