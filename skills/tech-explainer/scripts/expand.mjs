#!/usr/bin/env node
// 図の型（figures）と決まった動き（reveal・trace）を、普通の nodes・edges・motion に書き出した場面のファイルを作る（型から抜ける出口）。
// 使い方:
//   node <skill>/scripts/expand.mjs <作品>/scenes/03-tree.js              # → <作品>/expanded/03-tree.js
//   node <skill>/scripts/expand.mjs <作品>/scenes/03-tree.js --out /tmp/03-tree.js
//   node <skill>/scripts/expand.mjs <作品>/scenes/03-tree.js --theme dark   # build の --theme と同じ。そのテーマで並べる
// 書き出したファイルを scenes/ の元のファイルと置き換えると、型を使わずに同じ箱・線・動き・秒数で build できる（そのあとは自由に直す）。
// 並べ方は作品のテーマの厚み（explainer.json の theme・depth。tech 8・dark 10・podcast 0）で決まるので、作品の explainer.json を読む（無ければ tech）。
// どのテーマ・厚みで並べたかを書き出したファイルの頭に書く（ほかのテーマで build すると箱のすき間がずれる。そのときは --theme で書き出し直す）。
// 声の長さ（narration/timing.json）は書き出さない（build がいつもどおり読む）。元のファイルのコメントと const は残らない（データだけ）。
// 書き出す先が既にあるとき（元の場面のファイルと同じときも）は止まる（上書きして型のデータを消さない）。上書きするなら --force
import { readFileSync, writeFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, relative } from 'node:path';
import vm from 'node:vm';
import { loadEngine } from './lib/engine-files.mjs';
import { isEntry } from './lib/entry.mjs';
import { loadExplainer, loadTheme } from './build.mjs';

const LINE_MAX = 160; // 1 行に収めるものの長さ（字数）。超えたら項目ごとに改行する
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
// 場面のファイルと同じ書き方（文字は ' で囲む）
const str = v => `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;
const key = k => (IDENT.test(k) ? k : str(k));
const entries = v => Object.entries(v).filter(([, x]) => x !== undefined);

function inline(v) {
  if (typeof v === 'string') return str(v);
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return `[${v.map(inline).join(', ')}]`;
  const es = entries(v);
  return es.length ? `{ ${es.map(([k, x]) => `${key(k)}: ${inline(x)}`).join(', ')} }` : '{}';
}
// 読みやすい JS の値（短いものは 1 行、長いものは項目ごとに改行）
export function toJs(v, ind = '') {
  const one = inline(v);
  if (v === null || typeof v !== 'object' || one.length + ind.length <= LINE_MAX) return one;
  const pad = `${ind}  `;
  if (Array.isArray(v)) return `[\n${v.map(x => pad + toJs(x, pad)).join(',\n')},\n${ind}]`;
  return `{\n${entries(v).map(([k, x]) => `${pad}${key(k)}: ${toJs(x, pad)}`).join(',\n')},\n${ind}}`;
}

function loadScene(file) {
  const sink = [];
  vm.runInNewContext(readFileSync(file, 'utf8'), { SCENES: sink }, { filename: basename(file) });
  if (sink.length !== 1) throw new Error(`SCENES.push が ${sink.length} 回（1 ファイル 1 場面）`);
  return sink[0];
}
// 作品の設定（テーマ）。--theme は build と同じく explainer.json の theme をこの書き出しだけ替える
function explainerOf(file, theme) {
  const work = dirname(dirname(file));
  if (existsSync(join(work, 'explainer.json'))) return loadExplainer(work, theme);
  if (theme) return { name: '解説動画', total: 99, theme: loadTheme(theme) };
  return { name: '解説動画', total: 99 }; // テーマが無いときは tech の色と厚み（lib.js の TECH）
}
function parseArgs(argv) {
  const val = k => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };
  const src = argv.find((a, j) => !a.startsWith('--') && !['--out', '--theme'].includes(argv[j - 1]));
  return { src, out: val('--out'), theme: val('--theme'), force: argv.includes('--force') };
}
// 書き出すファイルの頭（どの図を・いつ・どのテーマと厚みで並べたか）
function headOf(name, raw, EXPLAINER, META) {
  const ids = (raw.figures || []).map(f => `${f.id}（${f.type}）`).join('・');
  const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const theme = (EXPLAINER.theme && EXPLAINER.theme.name) || 'tech', depth = META.DEPTH && META.DEPTH.on ? Number(META.DEPTH.size) || 0 : 0;
  return `// scripts/expand.mjs が ${name} の図 ${ids}を、普通の nodes・edges・motion に書き出した（${day}）。\n` +
    '// scenes/ の元のファイルと置き換えて使う（型を使わずに、同じ箱・線・動きになる）。名前（<図>.<名前>）はそのまま\n' +
    `// 並べ方はテーマ ${theme}（疑似 3D の厚み ${depth}px）で決めた。ほかのテーマで build するなら --theme <名前> で書き出し直す\n`;
}

// 書き出す先を確かめる（2026-12-10 のレビュー: 確かめずに上書きしていたので、--out が元の場面でも型のデータが消えた）。止める理由の文か ''
function overwriteStop(dest, file, force) {
  if (force || !existsSync(dest)) return '';
  const where = relative(process.cwd(), dest) || dest;
  if (realpathSync(dest) === realpathSync(file)) return `書き出す先 ${where} は元の場面のファイル（上書きすると型のデータ〈figures〉が消える）。別の --out を選ぶ（置き換えるなら、元を残してから --force を付ける）`;
  return `書き出す先 ${where} は既にある（上書きしない）。上書きするなら --force を付ける`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.src || args.out === null || args.theme === null) { console.error('使い方: node expand.mjs <作品>/scenes/NN-x.js [--out <書き出す先>] [--theme <名前>] [--force]'); process.exit(2); }
  const file = resolve(args.src);
  const name = basename(file);
  let EXPLAINER, META;
  // 作品の設定とエンジンを読めないときは、場面の間違いと分けて止める（build と同じ exit 2）
  try { EXPLAINER = explainerOf(file, args.theme); META = loadEngine(EXPLAINER).ENGINE_META; } catch (e) { console.error(`エラー ${e.message}`); process.exit(2); }
  let raw, out;
  try {
    raw = loadScene(file);
    const usesMacro = (raw.steps || []).some(s => (s.motion || []).some(m => m && ['reveal', 'trace'].includes(m.do)));
    if (raw.figures == null && !usesMacro) { console.error(`${name}: 型（figures）が無い（書き出すものが無い）`); process.exit(1); }
    const { figures, ...rest } = META.expandFigures(raw, name);
    out = rest;
  } catch (e) {
    const list = e && e.name === 'FigureError' ? e.errors : [`${name}: ${e.message}`];
    list.forEach(m => console.error(`エラー ${m}`));
    process.exit(1);
  }
  const dest = resolve(args.out || join(dirname(dirname(file)), 'expanded', name));
  const stop = overwriteStop(dest, file, args.force);
  if (stop) { console.error(`エラー ${stop}`); process.exit(1); }
  const head = headOf(name, raw, EXPLAINER, META);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, `${head}SCENES.push(${toJs(out)});\n`);
  console.log(`wrote ${relative(process.cwd(), dest) || dest}（箱 ${out.nodes.length}・線 ${out.edges.length}・ステップ ${out.steps.length}）`);
}

// 直接呼ばれたときだけ main を動かす（別名を通るパスでも。scripts/lib/entry.mjs）
if (isEntry(import.meta.url)) main();
