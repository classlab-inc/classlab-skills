#!/usr/bin/env node
// 動きが時刻だけで決まるか（どの時刻へ飛んでも、前に何を描いたかに関わらず同じ姿になるか）を確かめる。
// 1 周目は時刻の早い順に、2 周目は遅い順に window.__seek(t) して、同じ時刻どうしを 2 つの面で比べる:
//   DOM: 画面の DOM（#frame の下の全要素の属性・インラインの style・字。ノードの場所・色・不透明度を全部含む）が違わないか（engine の約束。違えば失敗）。
//        style の宣言は名前の順に並べて比べる（ブラウザが宣言を書いた順に並べるため。順番は見た目に関係しない）。
//        display: none の部分木は中を見ない（今の場面ではない場面は描き直さないので、前に描いたときのまま残る。見た目には出ない）
//   画像: 撮った PNG が 1 バイトも違わないか。違うときは画素を比べ、差が小さければ「ラスタの揺れ」として分けて数える
//         （差 2/255 以下で 0.05% 以下の画素か、差 1/255 だけで 0.5% 以下の画素。決まりは lib/jitter.mjs）
// 1 周目の画像は --out に残す（動きの途中のコマを Read で見るのにも使える）。違いがあれば 2 周目の画像も残す。DOM か画像が違えば終了コード 1。
// 使い方:
//   node <skill>/scripts/same-frame.mjs <作品>/captures/scene-01.html                 # 時刻は自動（下）
//   node <skill>/scripts/same-frame.mjs <html> --scene 01 --times 3.2,7.75 --out /tmp/sf/
//   --strict: 画像は 1 バイトも違わないことを求める（ラスタの揺れも失敗にする）
// 自動の時刻: 各ステップの頭＋0.05 秒・各動き（motion）の 1/3 と 2/3・各ステップの終わり−0.04 秒
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { loadPuppeteer, openPage } from './lib/browser.mjs';
import { isJitter, jitterText } from './lib/jitter.mjs';

const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && ['--scene', '--times', '--out'].includes(argv[i - 1])));
if (!positional[0]) { console.error('使い方: node same-frame.mjs <build した html> [--scene 01] [--times 1.2,3.4] [--out dir] [--strict]'); process.exit(2); }
const file = resolve(positional[0]);
const outDir = resolve(opt('out') || join(dirname(file), `same-frame-${basename(file, '.html')}`));
const sceneArg = opt('scene');
const timesArg = opt('times');
const strict = argv.includes('--strict');
const round = t => Math.round(t * 1000) / 1000;
const name = (t, suffix) => join(outDir, `t${t.toFixed(3).padStart(8, '0')}${suffix || ''}.png`);

function autoTimes(scenes) {
  const ts = [];
  scenes.forEach(sc => sc.steps.forEach(st => {
    ts.push(st.start + 0.05, st.end - 0.04);
    (st.motion || []).forEach(m => { ts.push(st.start + m.at + m.dur / 3, st.start + m.at + m.dur * 2 / 3); });
  }));
  return [...new Set(ts.map(round))].filter(t => t >= 0).sort((a, b) => a - b);
}
// 2 枚の PNG の画素をページの中で比べる（追加の道具を入れずに済むように canvas で読む）
async function pixelDiff(page, a, b) {
  return page.evaluate(async (a64, b64) => {
    const load = async s => createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
    const [A, B] = await Promise.all([load(a64), load(b64)]);
    const read = img => { const c = new OffscreenCanvas(img.width, img.height); const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, img.width, img.height).data; };
    const da = read(A), db = read(B);
    let max = 0, count = 0;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
      if (d) { count++; if (d > max) max = d; }
    }
    return { max, count, total: da.length / 4 };
  }, a.toString('base64'), b.toString('base64'));
}

mkdirSync(outDir, { recursive: true });
const puppeteer = await loadPuppeteer();
const { browser, page, errors } = await openPage(puppeteer, file, { width: 1920, height: 1080, scale: 1 });
const domBad = [], pixBad = [], jitter = [];
let times = [];
try {
  if (sceneArg) {
    await page.goto(`${pathToFileURL(file).href}?capture=1&speed=1&scene=${encodeURIComponent(sceneArg)}`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
  }
  const ok = await page.evaluate(() => typeof window.__seek === 'function' && typeof window.__steps === 'function');
  if (!ok) throw new Error('window.__seek / __steps が無い（engine が動いていないか、読み込みでエラー）');
  const scenes = await page.evaluate(() => window.__steps());
  const D = await page.evaluate(() => window.__duration());
  times = [...new Set((timesArg ? timesArg.split(',').map(Number).filter(Number.isFinite) : autoTimes(scenes)).map(t => Math.min(round(t), D)))];
  if (!times.length) throw new Error(timesArg ? `--times「${timesArg}」に使える時刻が無い（秒をカンマで区切る）` : '撮る時刻が無い（場面が無いか ?scene の指定が違う）');
  const shoot = async t => {
    // DOM は意味で比べる: 要素ごとに、属性（style 以外）と style の宣言を名前の順に並べて書き出す（宣言を書いた順番の違いは見ない）
    const html = await page.evaluate(x => {
      window.__seek(x);
      const out = [];
      const walk = e => {
        // 出していない（display: none の）部分木は見た目に効かないので、中までは見ない（今の場面ではない場面の層など）
        if (e.style && e.style.display === 'none') { out.push(`<${e.tagName} hidden>`); return; }
        const attrs = Array.from(e.attributes).filter(a => a.name !== 'style').map(a => `${a.name}=${a.value}`).sort();
        const style = Array.from(e.style).sort().map(p => `${p}:${e.style.getPropertyValue(p)}`);
        const text = Array.from(e.childNodes).filter(c => c.nodeType === 3).map(c => c.nodeValue).join('');
        out.push(`<${e.tagName} ${attrs.join(' ')} {${style.join(';')}}>${text}`);
        Array.from(e.children).forEach(walk);
      };
      walk(document.getElementById('frame'));
      return out.join('\n');
    }, t);
    return { dom: createHash('sha1').update(html).digest('hex'), png: Buffer.from(await page.screenshot({ type: 'png' })) };
  };
  const first = new Map();
  for (const t of times) {
    const s = await shoot(t);
    first.set(t, s);
    writeFileSync(name(t), s.png);
  }
  for (const t of [...times].reverse()) {
    const s = await shoot(t), f = first.get(t);
    if (s.dom !== f.dom) domBad.push(t);
    if (s.png.equals(f.png)) continue;
    writeFileSync(name(t, '-2nd'), s.png);
    const d = await pixelDiff(page, f.png, s.png);
    (isJitter(d) && !strict ? jitter : pixBad).push({ t, ...d });
  }
} catch (e) {
  await browser.close();
  console.error(`止まった: ${e.message}`);
  process.exit(2);
}
await browser.close();
const rel = (p) => relative(process.cwd(), p) || p;
const fmt = list => list.map(x => `${x.t.toFixed(3)}（差 ${x.max}/255・${x.count} 画素）`).join(', ');
console.log(`${rel(file)}${sceneArg ? `（場面 ${sceneArg}）` : ''}: ${times.length} 個の時刻を 2 回ずつ撮った（1 周目は早い順、2 周目は遅い順）→ ${rel(outDir)}/`);
if (errors.length) console.log(`ページのエラー ${errors.length} 件:\n  ${errors.join('\n  ')}`);
console.log(domBad.length ? `DOM が違う時刻 ${domBad.length} 個: ${domBad.map(t => t.toFixed(3)).join(', ')}（engine の状態が前のコマに依存している）` : `DOM: 全部一致（${times.length} / ${times.length}）`);
const exact = times.length - pixBad.length - jitter.length;
console.log(`画像: 完全に一致 ${exact} / ${times.length}`);
if (jitter.length) console.log(`  ラスタの揺れ（${jitterText()}）${jitter.length} 個: ${fmt(jitter)}`);
if (pixBad.length) console.log(`  一致しない ${pixBad.length} 個: ${fmt(pixBad)}（-2nd.png と見比べる）`);
if (errors.length || domBad.length || pixBad.length) process.exit(1);
