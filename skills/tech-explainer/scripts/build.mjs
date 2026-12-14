#!/usr/bin/env node
// 作品のフォルダ（scenes/ と explainer.json がある所）の場面と、スキルの engine/ を 1 枚の HTML にまとめる。まとめる前に場面を静的に検証する。
// 使い方（<作品> を省くと、今いるフォルダを作品のフォルダとして使う）:
//   node <skill>/scripts/build.mjs <作品>                          # 全場面 → <作品>/explainer.html
//   node <skill>/scripts/build.mjs <作品> --scene 03               # 場面 03 だけ → <作品>/captures/scene-03.html
//   node <skill>/scripts/build.mjs <作品> --scene 03,04 --out /tmp/x.html
//   --theme dark: explainer.json の theme をこの build だけ替える（見比べ用）。--force: エラーがあっても出力する（原因の切り分け用）
// explainer.json: { "name": "RAG の 4 段階｜社内勉強会", "theme": "tech", "total": 8 }（theme はスキルの themes/<名前>.json）
//   "depth": false（または { "on": false } や { "size": 12 }）で、その作品だけテーマの疑似 3D を替えられる（false で v1 と同じ平らな見た目）
// 検証: 参照切れ（edges の from/to、set・badges・label・delay・motion の id）、ステージからはみ出すノード（move の行き先も）、
//       字幕の長さ（1 行全角 34 字・2 行まで）、テーマの色以外の色、絵文字、知らない項目名・kind・icon・状態・tone・pos・動き、
//       motion の対象の種類（pop はノードと行・grow は矢印・弧・棒・線 など。scripts/validate-motion.mjs）とステップに収まるか、
//       場面のステップ数と秒数、ステージの中の 24px 未満の字（注意）、badges の until、delay が長すぎないか（注意）、
//       箱が字に対して小さい（字と枠の余白 左右 16px・上下 10px が取れないかもしれない。✓ が出る箱は ✓ の分も。注意）、
//       下の帯に近い箱（厚みを含めて 24px 未満。注意）、章の扉（chapter: { title, bridge, reading }）の項目と字数、
//       形（shape）・太い輪郭（thick）・塗りつぶし（solid）・最初の状態（state）・点線（dotted）・両向きの矢印（arrow: 'both'）
//       第 2 回の部品の値と組み合わせ（線: tone・headTone〈tone か lane と via と〉・weight〈lane は arrow: 'none' と〉・labelPos・labelSeg〈区間の番号〉・fromEnd・toEnd〈arrow: 'none' と〉・
//       curve〈via と一緒に書けない〉・font、箱: fill・tone・ring〈丸だけ〉・font・aside・tagTone・radius・stack。fill: はテーマの色の名前なら色の直書きとみなさない）
// 図の型（figures）と決まった動き（reveal・trace）は、engine の normalizeScene が普通の nodes・edges・motion に置き換えてから検証する
//   （型のデータの間違いは「エラー <場面のファイル>: 図 <id>（<型>）: …」。型の約束は engine/figures/README.md）
// 章の扉の声は narration/timing.json の step 0（voice.mjs が作る）。扉と場面の切り替え（0.8 秒）を含めた全体の秒数も出す
// 色の検査（color: など）は、ノード・線・行の id と同じ語は外して見る（set や badges のキーに id「fill」などを使えるように）
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, resolve, join, relative } from 'node:path';
import vm from 'node:vm';
import { validateMotion, validateGeomNode, validateBar, checkMovedBounds } from './validate-motion.mjs';
import { SKILL, readEngine, loadEngine } from './lib/engine-files.mjs';
import { isEntry } from './lib/entry.mjs';

const ALLOWED_GLYPHS = new Set(['✓', '✕', '⏸']);
const TAILS = ['left', 'right', 'bottom', 'top'];
const HEX = /^#[0-9a-fA-F]{6}$/;

function parseArgs(argv) {
  const withValue = new Set(['--scene', '--out', '--theme']);
  const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
  const positional = argv.filter((a, i) => !a.startsWith('--') && !(i > 0 && withValue.has(argv[i - 1])));
  return { work: positional[0], scene: opt('scene'), out: opt('out'), theme: opt('theme'), force: argv.includes('--force') };
}

// engine の読む順と図の型（engine/figures/*.js）は scripts/lib/engine-files.mjs。本体（engine.js）の先頭のコメントが場面の書き方（API）

// ------------------------------------------------------------------ 作品の設定とテーマ
export function loadTheme(name) {
  if (!/^[A-Za-z0-9_-]+$/.test(String(name))) throw new Error(`テーマの名前「${name}」は英数字・_・- だけで書く（スキルの themes/<名前>.json）`);
  const file = join(SKILL, 'themes', `${name}.json`);
  if (!existsSync(file)) {
    const have = readdirSync(join(SKILL, 'themes')).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, ''));
    throw new Error(`テーマ「${name}」が無い（${have.join('・')}）`);
  }
  const t = JSON.parse(readFileSync(file, 'utf8'));
  const c = t.colors || {};
  ['ink', 'gray', 'accent', 'white'].forEach(k => { if (!c[k]) throw new Error(`テーマ ${name}: colors.${k} が無い`); });
  Object.entries(c).forEach(([k, v]) => { if (!HEX.test(v)) throw new Error(`テーマ ${name}: colors.${k}「${v}」は #rrggbb で書く`); });
  return { ...t, name: t.name || name };
}
export function loadExplainer(work, themeOverride) {
  const file = join(work, 'explainer.json');
  if (!existsSync(file)) {
    throw new Error(`${file} が無い。作品のフォルダに置く: { "name": "RAG の 4 段階｜社内勉強会", "theme": "tech", "total": 8 }`);
  }
  const x = JSON.parse(readFileSync(file, 'utf8'));
  if (!x.name || typeof x.name !== 'string') throw new Error('explainer.json: name（左上の番組名）を文字で書く');
  if (!Number.isInteger(x.total) || x.total < 1) throw new Error('explainer.json: total（右上の「N / total」の total）を 1 以上の整数で書く');
  const base = loadTheme(themeOverride || x.theme || 'tech');
  if (x.depth != null && x.depth !== false && typeof x.depth !== 'object') throw new Error('explainer.json: depth は false か { on, size, side, shadow }');
  const depth = x.depth === false ? { ...(base.depth || {}), on: false } : x.depth ? { ...(base.depth || {}), ...x.depth } : base.depth;
  return { name: x.name, total: x.total, theme: { ...base, depth } };
}
export function loadEngineMeta(EXPLAINER) {
  return loadEngine(EXPLAINER).ENGINE_META;
}
function loadSceneFile(file, dir) {
  const src = readFileSync(join(dir, file), 'utf8');
  const sink = [];
  vm.runInNewContext(src, { SCENES: sink }, { filename: file });
  // 声の長さ（voice.mjs が書く <作品>/narration/timing.json）を各ステップの voice に入れる。エンジンが声の分だけステップを延ばす
  const timingFile = join(dirname(dir), 'narration', 'timing.json');
  if (existsSync(timingFile)) {
    const rows = JSON.parse(readFileSync(timingFile, 'utf8'))[String(file).slice(0, 2)] || [];
    sink.forEach(sc => (sc.steps || []).forEach((st, i) => {
      const r = rows.find(x => x.step === i + 1);
      if (r && r.sec > 0 && st.voice == null) st.voice = r.sec;
    }));
  }
  return { src, raw: sink };
}

// ------------------------------------------------------------------ 検証
function validateNodes(sc, ctx) {
  const { META, err, warn, num, area, isCard, nodeIds, unknown } = ctx;
  const isGeom = n => META.GEOM.includes(n.kind);
  sc.nodes.forEach((n, i) => {
    const where = `ノード ${n.id || `#${i}`}`;
    unknown(Object.fromEntries(Object.entries(n).filter(([k]) => !['p0', 'p1', 'c', 'geomError'].includes(k))), META.KEYS.node, where);
    if (!META.KINDS.includes(n.kind)) err(`${where}: kind「${n.kind}」は無い（${META.KINDS.join('・')}）`);
    if (n.icon && !META.ICON_NAMES.includes(n.icon)) err(`${where}: icon「${n.icon}」は無い（${META.ICON_NAMES.join(' ')}）`);
    if (isGeom(n)) validateGeomNode(n, where, nodeIds, err, num);
    if (!['x', 'y', 'w', 'h'].every(k => num(n[k]))) { err(`${where}: x・y・w・h は数で書く`); return; }
    if (!isGeom(n) && (n.w <= 0 || n.h <= 0)) err(`${where}: w・h は正の数`);
    const pad = isGeom(n) ? 16 : 0; // 矢印・弧の枠は先の三角の分だけ広げてあるので、その分は見逃す
    if (n.x + pad < area.x0 || n.y + pad < area.y0 || n.x + n.w - pad > area.x1 || n.y + n.h - pad > area.y1) {
      err(`${where}: ${isCard ? '画面' : 'ステージ'}からはみ出す（${Math.round(n.x)},${Math.round(n.y)} ${Math.round(n.w)}×${Math.round(n.h)}。範囲は x ${area.x0}〜${area.x1}・y ${area.y0}〜${area.y1}）`);
    }
    if (n.kind === 'bar') validateBar(n, where, err, warn, num, META);
    validateTimeParts(n, where, err);
    validateNodeLook(n, where, err, META);
    if (n.layout && n.layout !== 'row') err(`${where}: layout は 'row' だけ`);
    if (n.tail && !TAILS.includes(n.tail)) err(`${where}: tail は ${TAILS.join('・')}`);
    if (n.align && !['left', 'center', 'right'].includes(n.align)) err(`${where}: align は left・center・right`);
    if (n.tagPos && !META.TAG_POS.includes(n.tagPos)) err(`${where}: tagPos は ${META.TAG_POS.join('・')}`);
    if (n.tagDx != null && !num(n.tagDx)) err(`${where}: tagDx は数（px）`);
    if (n.iconSide && !['left', 'right'].includes(n.iconSide)) err(`${where}: iconSide は left・right`);
    if (n.iconSide && n.layout !== 'row') warn(`${where}: iconSide は layout: 'row' のときだけ効く`);
    if (n.lineSize != null && !(num(n.lineSize) && n.lineSize > 0)) err(`${where}: lineSize は正の数（px）`);
    if (n.value != null && !num(n.value)) err(`${where}: value は数`);
    if (n.digits != null && !(Number.isInteger(n.digits) && n.digits >= 0 && n.digits <= 6)) err(`${where}: digits は 0〜6 の整数`);
    if (!isCard) {
      [['size', n.size], ['subSize', n.subSize], ['lineSize', n.lineSize]].forEach(([k, v]) => {
        if (num(v) && v < META.MIN_SIZE) warn(`${where}: ${k} が ${v}px（ステージの中の字は ${META.MIN_SIZE}px 以上）`);
      });
    }
    (n.lines || []).forEach((l, j) => {
      unknown(l, META.KEYS.line, `${where}.lines[${j}]`);
      if (l.tagTone && !META.LINE_TONES.includes(l.tagTone)) err(`${where}.lines[${j}]: tagTone は ${META.LINE_TONES.join('・')}`);
      if (l.value != null && !num(l.value)) err(`${where}.lines[${j}]: value は数`);
    });
    // 箱が字に対して小さくないか（label とステップで差し替える label・sub・行・アイコン・✓ に、字と枠の余白 MARGIN を足した見積もり）。
    // 確かな測り方は check の DOM の検査（「余白が足りない」）。ここは見積もりなので注意だけ
    const labelsOf = [{ text: n.label, size: n.size }].concat(sc.steps.map(s => (s.label || {})[n.id]).filter(v => v != null)
      .map(v => (typeof v === 'object' ? { text: v.text, size: v.size || n.size } : { text: v, size: n.size })));
    if (!META.FRAMELESS.includes(n.kind) && !isGeom(n) && !['frame', 'bar', 'span'].includes(n.kind)) {
      const willCheck = META.reservesCheck(n, sc.nodes, id => sc.steps.some(s => Object.entries(s.set || {}).some(([k, v]) => k === id && META.stateParts(v).includes('done'))));
      const need = META.contentNeed(n, labelsOf, willCheck, META.MARGIN, META.textUnits);
      const what = `字と枠の余白（左右 ${META.MARGIN.padX}px・上下 ${META.MARGIN.padY}px）${willCheck ? 'と ✓ の分' : ''}を含めて`;
      if (need.w > n.w + 1) warn(`${where}: 箱の幅が字に対して小さいかもしれない（${what}約 ${Math.round(need.w)}px 要る / w ${n.w}）「${String(n.label || n.sub || '').replace(/\n/g, ' ').slice(0, 16)}」`);
      if (need.h > n.h + 1) warn(`${where}: 箱の高さが字に対して小さいかもしれない（${what}約 ${Math.round(need.h)}px 要る / h ${n.h}）「${String(n.label || n.sub || '').replace(/\n/g, ' ').slice(0, 16)}」`);
    }
  });
  sc.nodes.filter(n => n.kind === 'arc' && Array.isArray(n.between)).forEach(n => n.between.forEach(id => {
    if (!nodeIds.has(id) || nodeIds.get(id).kind !== 'arrow') err(`ノード ${n.id}: between の「${id}」は矢印（kind: 'arrow'）の id`);
  }));
}
// 形・太い輪郭・塗りつぶし・最初の状態（state。図の型の箱は plain）
function validateNodeLook(n, where, err, META) {
  if (n.shape != null) {
    if (!META.SHAPES.includes(n.shape)) err(`${where}: shape は ${META.SHAPES.join('・')}`);
    else if (n.kind !== 'box') err(`${where}: shape は kind: 'box' に使う（「${n.kind}」）`);
    else if (n.layout === 'row') err(`${where}: shape と layout: 'row' は一緒に使えない`);
  }
  if (n.thick != null && typeof n.thick !== 'boolean') err(`${where}: thick は true か false（太い輪郭）`);
  if (n.solid != null) {
    if (typeof n.solid !== 'boolean') err(`${where}: solid は true か false（輪郭の色で塗りつぶす。UML の開始の黒丸）`);
    else if (n.solid && n.kind !== 'box') err(`${where}: solid は kind: 'box' に使う（「${n.kind}」）`);
    else if (n.solid && (n.label || n.sub || n.icon || n.lines)) err(`${where}: solid（塗りつぶし）の箱には字・アイコンを置かない（字は塗りと同じ色で見えない）`);
  }
  if (n.state != null && !META.SKINS.includes(n.state)) err(`${where}: state（最初の状態）は ${META.SKINS.join('・')}`);
  validateNodeParts(n, where, err, META);
}
// 第 3 回の部品: 帯（span）の dotted、半透明の円（translucent。shape: 'circle' の箱だけ）、重なってよい印（overlap）
function validateTimeParts(n, where, err) {
  const bool = (k, what) => { if (n[k] != null && typeof n[k] !== 'boolean') err(`${where}: ${k} は true か false（${what}）`); };
  bool('dotted', '帯を塗らずに真ん中の点線にする');
  bool('translucent', '丸を半透明にする');
  bool('overlap', '重なってよい印');
  if (n.dotted === true && n.kind !== 'span') err(`${where}: dotted は kind: 'span'（帯）に使う（線の点線は edges の dotted）`);
  if (n.translucent === true && !(n.kind === 'box' && n.shape === 'circle')) err(`${where}: translucent は shape: 'circle' の箱（kind: 'box'）に使う`);
  // 開いた長方形（DFD の保管所）の仕切りの左の字
  if (n.head != null) {
    if (n.shape !== 'open') err(`${where}: head は shape: 'open' の箱に使う（左右が開いた長方形の仕切りの左の字）`);
    else if (typeof n.head !== 'string' || !n.head) err(`${where}: head は空でない文字（仕切りの左の字。DFD の保管所の id）`);
  }
}
// 第 2 回の箱の部品（塗り fill・輪郭や字の色 tone・丸の輪 ring・等幅 font・右の字 aside・枠の札の色 tagTone・角の丸み radius・束 stack）
const ASIDE_ID = /^[^\s+]+$/;
function validateNodeParts(n, where, err, META) {
  const oneOf = (k, list) => { if (n[k] != null && !(list || []).includes(n[k])) err(`${where}: ${k} は ${(list || []).join('・')}`); };
  oneOf('fill', META.FILLS);
  oneOf('tone', META.NODE_TONES);
  oneOf('font', META.FONTS);
  oneOf('tagTone', META.TONES);
  if (n.ring != null) {
    if (n.shape !== 'circle') err(`${where}: ring は shape: 'circle' の箱に使う（丸の外の輪）`);
    else oneOf('ring', META.FILLS);
  }
  if (n.radius != null && !(typeof n.radius === 'number' && Number.isFinite(n.radius) && n.radius >= 0)) err(`${where}: radius は 0 以上の数（角の丸み px）`);
  if (n.stack != null && typeof n.stack !== 'boolean') err(`${where}: stack は true か false（同じ箱を 2 枚重ねた束）`);
  const a = n.aside;
  if (a != null && !(a && typeof a === 'object' && typeof a.id === 'string' && ASIDE_ID.test(a.id) && typeof a.text === 'string')) {
    err(`${where}: aside は { id, text }（id は空白・+ を含まない名前、text は文字。size〈字の大きさ px〉も書ける）`);
  } else if (a != null && a.size != null && !posNum(a.size)) err(`${where}: aside の size は正の数（右の字の大きさ px）`);
  if (n.tagSize != null && !posNum(n.tagSize)) err(`${where}: tagSize は正の数（枠の札の字の大きさ px）`);
  if (n.padScale != null && n.kind !== 'table') err(`${where}: padScale は kind: 'table' の箱に使う（表の中の余白の倍率）`);
  else if (n.padScale != null && !posNum(n.padScale)) err(`${where}: padScale は正の数（表の中の余白の倍率。図の大きさ size で大きくした表に仕組みが書く）`);
}
const posNum = v => typeof v === 'number' && Number.isFinite(v) && v > 0;
function validateEdges(sc, ctx) {
  const { META, err, num, area, nodeIds, unknown } = ctx;
  sc.edges.forEach((e, i) => {
    const where = `線 ${e.id || `#${i}`}`;
    unknown(e, META.KEYS.edge, where);
    if (!nodeIds.has(e.from)) err(`${where}: from「${e.from}」というノードが無い`);
    if (!nodeIds.has(e.to)) err(`${where}: to「${e.to}」というノードが無い`);
    [e.from, e.to].forEach(id => { if (nodeIds.has(id) && META.GEOM.includes(nodeIds.get(id).kind)) err(`${where}: 矢印・弧（${id}）には線をつなげない`); });
    ['fromSide', 'toSide'].forEach(k => { if (e[k] && !META.SIDES.includes(e[k])) err(`${where}: ${k} は ${META.SIDES.join('・')}`); });
    if (e.arrow && !META.EDGE_ARROWS.includes(e.arrow)) err(`${where}: arrow は ${META.EDGE_ARROWS.join('・')}`);
    if (e.dotted != null && typeof e.dotted !== 'boolean') err(`${where}: dotted は true か false（ずっと点線）`);
    if (e.state != null && !META.SKINS.includes(e.state)) err(`${where}: state（最初の状態）は ${META.SKINS.join('・')}`);
    ['fromGap', 'toGap', 'fromShift', 'toShift'].forEach(k => { if (e[k] != null && !num(e[k])) err(`${where}: ${k} は数（px）`); });
    validateEdgeParts(e, where, err, num, META);
    (e.via || []).forEach((p, j) => {
      if (!Array.isArray(p) || !num(p[0]) || !num(p[1])) { err(`${where}: via[${j}] は [x, y]`); return; }
      if (p[0] < area.x0 || p[0] > area.x1 || p[1] < area.y0 || p[1] > area.y1) err(`${where}: via[${j}] がステージの外`);
    });
  });
}
// 第 2 回の線の部品（色 tone・太さ weight・札の場所 labelPos・labelSeg・端の記号 fromEnd・toEnd・弧 curve・等幅 font・最初の区間の色 headTone）と、
// 組み合わせの誤り
function validateEdgeParts(e, where, err, num, META) {
  const oneOf = (k, list) => { if (e[k] != null && !list.includes(e[k])) err(`${where}: ${k} は ${list.join('・')}`); };
  oneOf('tone', META.EDGE_TONES);
  oneOf('headTone', META.EDGE_TONES);
  validateHeadTone(e, where, err);
  oneOf('weight', META.EDGE_WEIGHTS);
  oneOf('labelPos', META.EDGE_POS);
  oneOf('fromEnd', META.END_MARKS);
  oneOf('toEnd', META.END_MARKS);
  oneOf('font', META.FONTS);
  if (e.weight === 'lane' && e.arrow !== 'none') err(`${where}: weight: 'lane'（管の線）は arrow: 'none' と一緒に書く（管に矢印は付けない）`);
  if ((e.fromEnd != null || e.toEnd != null) && e.arrow !== 'none') err(`${where}: fromEnd・toEnd は arrow: 'none' と一緒に書く（端の記号と矢印は重ねない）`);
  if (e.curve != null && !num(e.curve)) err(`${where}: curve は数（弧のふくらみ px。正は進む向きの左）`);
  if (e.labelSize != null && !posNum(e.labelSize)) err(`${where}: labelSize は正の数（札の字の大きさ px）`);
  if (e.curve != null && (e.via || []).length) err(`${where}: curve と via は一緒に使えない（弧は 2 点を結ぶ）`);
  if (e.labelSeg == null) return;
  const n = (e.via || []).length + 1;
  if (e.curve != null) err(`${where}: labelSeg は curve と一緒に使えない（弧の札は弧の真ん中）`);
  else if (!(Number.isInteger(e.labelSeg) && e.labelSeg >= -n && e.labelSeg < n)) err(`${where}: labelSeg は区間の番号（0〜${n - 1}。−1 は最後の区間）`);
}
function validateStep(s, i, sc, ctx) {
  const { META, err, warn, num, isCard, nodeIds, lineIds, edgeIds, unknown, targetType } = ctx;
  const posList = { node: META.NODE_POS, edge: META.EDGE_POS, line: META.LINE_POS };
  const where = `ステップ ${i + 1}`;
  unknown(Object.fromEntries(Object.entries(s).filter(([k]) => !['index', 'start', 'end', 'motionBad'].includes(k))), META.KEYS.step, where);
  Object.entries(s.set || {}).forEach(([id, v]) => {
    const tt = targetType(id);
    if (!tt) err(`${where}: set の「${id}」というノード・線・行が無い`);
    const parts = META.stateParts(v);
    if (!parts.length) err(`${where}: set の ${id} の状態が空`);
    parts.forEach(part => {
      if (!META.STATES.includes(part)) err(`${where}: set の ${id} の状態「${part}」は無い（${META.STATES.join('・')}。'done+dim' のように + で重ねられる）`);
      if (part === 'redraw' && tt && tt !== 'edge') err(`${where}: set の ${id}: 'redraw' は線だけに使える`);
    });
    if (parts.filter(x => META.SKINS.includes(x) || x === 'redraw').length > 1) warn(`${where}: set の ${id} に状態が 2 つ以上ある（「${v}」。後のものが効く）`);
  });
  Object.entries(s.label || {}).forEach(([id, v]) => {
    const n = nodeIds.get(id);
    if (!n) { err(`${where}: label の「${id}」というノードが無い（差し替えられるのはノードの label だけ）`); return; }
    if (['frame', 'logo', 'arrow', 'arc', 'bar', 'span'].includes(n.kind)) err(`${where}: label の ${id}: ${n.kind} の label は差し替えられない`);
    if (v && typeof v === 'object') {
      unknown(v, META.KEYS.relabel, `${where}: label の ${id}`);
      if (v.size != null && !(num(v.size) && v.size > 0)) err(`${where}: label の ${id} の size は正の数`);
      if (!isCard && num(v.size) && v.size < META.MIN_SIZE) warn(`${where}: label の ${id} の size が ${v.size}px（${META.MIN_SIZE}px 以上）`);
      if (v.mark && !String(v.text || '').includes(v.mark)) err(`${where}: label の ${id} の mark が text に含まれない`);
    } else if (typeof v !== 'string') err(`${where}: label の ${id} は文字か { text, size, mark }`);
  });
  Object.entries(s.delay || {}).forEach(([id, d]) => {
    if (!targetType(id)) err(`${where}: delay の「${id}」というノード・線・行が無い`);
    if (!(num(d) && d >= 0)) err(`${where}: delay の ${id} は 0 以上の秒`);
    else if (d + META.T_SLOW > s.dur) warn(`${where}: delay の ${id}（${d} 秒）＋切り替え ${META.T_SLOW} 秒がステップの長さ ${s.dur} 秒を超える`);
  });
  validateMotion(s, where, { nodeIds, lineIds, edgeIds, META, err, warn, num, sc });
  (s.badges || []).forEach((b, j) => {
    const bw = `${where}: badges[${j}]`;
    unknown(b, META.KEYS.badge, bw);
    const tt = targetType(b.on);
    if (!tt) err(`${bw}: on「${b.on}」というノード・線・行が無い`);
    if (!b.text && !b.icon) err(`${bw}: text か icon が要る`);
    if (b.tone && !META.TONES.includes(b.tone)) err(`${bw}: tone は ${META.TONES.join('・')}`);
    if (b.icon && !META.ICON_NAMES.includes(b.icon)) err(`${bw}: icon「${b.icon}」は無い`);
    if (b.pos && tt && !posList[tt].includes(b.pos)) err(`${bw}: ${tt === 'node' ? 'ノード' : tt === 'edge' ? '線' : '行'}の pos は ${posList[tt].join('・')}`);
    if (b.at != null && !(num(b.at) && b.at >= 0 && b.at <= 1)) err(`${bw}: at は 0〜1`);
    if (b.text && META.textUnits(b.text) > 16) warn(`${bw}: バッジの字が長い（全角 ${META.textUnits(b.text)} 字）`);
    if (b.until != null && b.until !== 'end' && !(Number.isInteger(b.until) && b.until >= i + 1 && b.until <= sc.steps.length)) {
      err(`${bw}: until はステップ番号（${i + 1}〜${sc.steps.length}）か 'end'`);
    }
  });
  if (s.status) {
    unknown(s.status, META.KEYS.status, `${where}: status`);
    if (!s.status.text) err(`${where}: status に text が要る（消すときは status: null）`);
    if (s.status.tone && !META.TONES.includes(s.status.tone)) err(`${where}: status の tone は ${META.TONES.join('・')}`);
    if (s.status.icon && !META.ICON_NAMES.includes(s.status.icon)) err(`${where}: status の icon「${s.status.icon}」は無い`);
    if (META.textUnits(s.status.text) > 14) warn(`${where}: 状態バッジの字が長い（全角 ${META.textUnits(s.status.text)} 字）`);
  }
  if (s.band) {
    unknown(s.band, META.KEYS.band, `${where}: band`);
    if (!s.band.text) err(`${where}: band に text が要る（消すときは band: null）`);
    if (META.textUnits(s.band.text) > META.BAND.maxUnits) err(`${where}: 帯の字が長い（全角 ${META.textUnits(s.band.text)} 字。${META.BAND.maxUnits} 字まで）`);
    if (s.band.mark && !s.band.text.includes(s.band.mark)) err(`${where}: band の mark が text に含まれない`);
  }
  if (s.dur != null && !(num(s.dur) && s.dur >= 1)) err(`${where}: dur は 1 秒以上の数`);
  const cap = String(s.caption || '');
  if (!isCard && !cap) warn(`${where}: caption が空`);
  const lines = cap.split('\n');
  if (lines.length > META.CAPTION.maxLines) err(`${where}: 字幕が ${lines.length} 行（${META.CAPTION.maxLines} 行まで）`);
  lines.forEach((ln, j) => {
    const u = META.textUnits(ln);
    if (u > META.CAPTION.maxUnits) err(`${where}: 字幕の ${j + 1} 行目が全角 ${u} 字（${META.CAPTION.maxUnits} 字まで。\\n で改行する）「${ln}」`);
  });
}
function validateLayout(sc, ctx) {
  const { META, warn, num, isCard } = ctx;
  const isGeom = n => META.GEOM.includes(n.kind);
  if (!isCard) {
    if (firstSetOwn(sc, ctx).length) warn('最初のステップに set がある（最初は全部 idle にする約束）');
    if (sc.steps.length < 5 || sc.steps.length > 8) warn(`ステップが ${sc.steps.length} 個（5〜8 の約束）`);
    if (sc.dur < 20 || sc.dur > 40) warn(`場面が ${sc.dur.toFixed(1)} 秒（20〜40 秒の約束）`);
    if (sc.steps.some(s => s.band)) {
      // 帯を出す場面: 箱の下の端（疑似 3D の厚みを含む）と帯のあいだに MARGIN.chrome（24px）を空ける。出し消しで帯と同時に出ない箱なら問題ない
      const depth = META.DEPTH && META.DEPTH.on ? (META.DEPTH.size || 0) : 0;
      sc.nodes.filter(n => !isGeom(n)).forEach(n => {
        const d = META.FRAMELESS.includes(n.kind) || ['frame', 'bar', 'span'].includes(n.kind) || n.translucent ? 0 : Math.min(depth, Math.min(n.w, n.h) * 0.15);
        const bottom = n.y + n.h + d;
        if (n.y < META.BAND.y1 && bottom > META.BAND.y0 - META.MARGIN.chrome) {
          warn(`ノード ${n.id} が下の帯（y ${META.BAND.y0}〜${META.BAND.y1}）${bottom > META.BAND.y0 ? 'にかかる' : `に近い（すき間 ${Math.round(META.BAND.y0 - bottom)}px）`}（厚みを含めて帯の上 ${META.MARGIN.chrome}px までに収める。帯と同時に出ないなら問題ない）`);
        }
      });
    }
  }
  // 重なり（静的。hidden 同士の入れ替えもあるので注意だけ。ステップごとの本当の重なりは check.mjs が DOM で見る）
  // 重なってよい印（半透明の円 translucent・overlap: true）の箱は外す（engine/inspect.js の free と同じ見方）
  const rects = sc.nodes.filter(n => !isGeom(n) && n.overlap !== true && n.translucent !== true && ['x', 'y', 'w', 'h'].every(k => num(n[k])));
  const inside = (p, c) => c.x >= p.x && c.y >= p.y && c.x + c.w <= p.x + p.w && c.y + c.h <= p.y + p.h;
  for (let i = 0; i < rects.length; i++) {
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const ov = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
      if (!ov) continue;
      if ((META.CONTAINERS.includes(a.kind) && inside(a, b)) || (META.CONTAINERS.includes(b.kind) && inside(b, a))) continue;
      warn(`ノード ${a.id} と ${b.id} の箱が重なる（同じ場所で出し消しするなら問題ない）`);
    }
  }
}
// 最初のステップの set のうち「最初は全部 idle」の約束に触れるもの。最初の状態（state）を書いた箱・線（図の型の箱と線は plain）と、
// その箱の行は約束の外なので数えない。名前（<図>.*）ではなく中身で見分けるので、expand.mjs で型から抜けた場面も元と同じ注意になる
function firstSetOwn(sc, ctx) {
  const { nodeIds, edgeIds, lineIds } = ctx;
  const owner = id => nodeIds.get(id) || edgeIds.get(id) || (lineIds.has(id) ? nodeIds.get(lineIds.get(id).parent) : null);
  return sc.steps.length ? Object.keys(sc.steps[0].set || {}).filter(id => { const x = owner(id); return !(x && x.state != null); }) : [];
}
function validateSource(src, ids, allowedHex, err, fills = []) {
  // 色らしい #（3・4・6・8 桁）だけを見る。数字だけの 3・4 桁（「#123」のような番号）は色とみなさない
  for (const m of src.matchAll(/#([0-9a-fA-F]{3,8})\b/g)) {
    const h = m[1].toLowerCase();
    if (![3, 4, 6, 8].includes(h.length) || (h.length <= 4 && /^\d+$/.test(h))) continue;
    if (!allowedHex.has(h)) err(`テーマの色以外の色「${m[0]}」を書いている（色は engine がテーマと状態から決める）`);
  }
  if (/\b(?:rgba?|hsla?)\s*\(/.test(src)) err('rgb()・hsl() で色を書いている（色は engine がテーマと状態から決める）');
  // set・badges などのキーに使った id（fill など）は色の指定ではないので外す
  // 箱の塗り fill にテーマの色の名前（fill: 'accentTint' など）を書くのは部品の書き方なので、色の直書きとみなさない
  for (const m of src.matchAll(/\b(color|fill|stroke|background)\s*:\s*(?:(['"])([\w-]*)\2)?/g)) {
    if (ids.has(m[1]) || (m[1] === 'fill' && fills.includes(m[3]))) continue;
    err('color・fill・stroke・background を書いている（色は engine がテーマと状態から決める。箱の塗りは fill: \'accentTint\' のようにテーマの色の名前で）');
    break;
  }
  for (const m of src.matchAll(/\p{Extended_Pictographic}/gu)) {
    if (!ALLOWED_GLYPHS.has(m[0])) err(`絵文字「${m[0]}」を使っている（アイコンは icon で指定する。記号は ✓ ✕ ⏸ だけ）`);
  }
}

// headTone は、色を固定した線（tone か lane）の、始まりから最初の via までの区間の色（via が無いと区間が無い）
function validateHeadTone(e, where, err) {
  if (e.headTone == null) return;
  if (!(e.via || []).length) err(`${where}: headTone は via と一緒に書く（始まりから最初の via までの区間の色）`);
  if (e.tone == null && e.weight !== 'lane') err(`${where}: headTone は tone か weight: 'lane' と一緒に書く（色を固定した線の最初の区間の色）`);
}

// 章の扉（chapter: { title, bridge, reading }）。title を省くと場面の title。bridge は声で読む（1〜2 文・2 行まで）
function validateChapter(sc, META, isCard, err, warn, unknown) {
  const ch = sc.chapter, D = META.DOOR;
  if (isCard) { err('chapter（章の扉）は stage の場面に書く（card には付けられない）'); return; }
  if (!ch || typeof ch !== 'object' || Array.isArray(ch)) { err('chapter は { title, bridge } と書く'); return; }
  unknown(ch, META.KEYS.chapter, 'chapter');
  if (ch.title != null && typeof ch.title !== 'string') err('chapter の title は文字（省くと場面の title）');
  if (typeof ch.bridge !== 'string' || !ch.bridge.trim()) err('chapter に bridge（前の章の困りごと → この章で足すもの。1〜2 文）が要る');
  if (ch.reading != null && typeof ch.reading !== 'string') err('chapter の reading は文字（声の読み。省くと bridge を readings.json で読む）');
  const title = String(ch.title != null ? ch.title : sc.title || '');
  if (!title) err('chapter の title が空（場面の title も無い）');
  title.split('\n').forEach(ln => { if (META.textUnits(ln) > D.titleUnits) warn(`chapter の title が長い（全角 ${META.textUnits(ln)} 字。${D.titleUnits} 字まで）`); });
  const lines = String(ch.bridge || '').split('\n');
  if (lines.length > D.maxLines) err(`chapter の bridge が ${lines.length} 行（${D.maxLines} 行まで。\\n で改行する）`);
  lines.forEach((ln, j) => { if (META.textUnits(ln) > D.maxUnits) err(`chapter の bridge の ${j + 1} 行目が全角 ${META.textUnits(ln)} 字（${D.maxUnits} 字まで。\\n で改行する）「${ln}」`); });
}

export function validateScene(sc, src, META, allowedHex) {
  const errors = [], warnings = [];
  const err = (m) => errors.push(m), warn = (m) => warnings.push(m);
  const isCard = sc.layout === 'card';
  const area = isCard ? META.CARD_AREA : META.STAGE;
  const unknown = (obj, keys, where) => Object.keys(obj || {}).forEach(k => { if (!keys.includes(k)) err(`${where}: 知らない項目「${k}」（使えるのは ${keys.join('・')}）`); });
  const num = (v) => typeof v === 'number' && Number.isFinite(v);

  unknown(Object.fromEntries(Object.entries(sc).filter(([k]) => !['file', 'key', 'dur', 'door'].includes(k))), META.KEYS.scene, '場面');
  if (!isCard) {
    if (!sc.title) err('title がない');
    if (!(Number.isInteger(sc.no) && sc.no >= 1 && sc.no <= META.SHOW.total)) err(`no は 1〜${META.SHOW.total} の整数（explainer.json の total。冒頭・最後のカードは layout: 'card' と no: 0）`);
    if (sc.mark && !String(sc.title || '').includes(sc.mark)) err(`mark「${sc.mark}」が title に含まれない`);
    if (META.textUnits(sc.title) > 22) warn(`title が長い（全角 ${META.textUnits(sc.title)} 字）。状態バッジとぶつかりやすい`);
  }
  if (sc.chapter != null) validateChapter(sc, META, isCard, err, warn, unknown);
  // id の一覧
  const nodeIds = new Map(), lineIds = new Map(), edgeIds = new Map();
  const dup = (id, where) => { if (nodeIds.has(id) || lineIds.has(id) || edgeIds.has(id)) err(`id「${id}」が重複（${where}）`); };
  sc.nodes.forEach((n, i) => {
    const where = `nodes[${i}]${n.id ? `（${n.id}）` : ''}`;
    if (!n.id) { err(`${where}: id がない`); return; }
    dup(n.id, where);
    nodeIds.set(n.id, n);
    (n.lines || []).forEach((l, j) => {
      if (!l.id) { err(`${where}.lines[${j}]: id がない`); return; }
      dup(l.id, `${where}.lines`);
      lineIds.set(l.id, { ...l, parent: n.id });
    });
    // aside（右に寄せた字）は行と同じに名前で出し入れする（set・pop・delay・badges で指せる）
    if (n.aside && typeof n.aside.id === 'string') { dup(n.aside.id, `${where}.aside`); lineIds.set(n.aside.id, { id: n.aside.id, text: n.aside.text, parent: n.id }); }
  });
  sc.edges.forEach((e, i) => {
    if (!e.id) { err(`edges[${i}]: id がない`); return; }
    dup(e.id, `edges[${i}]`);
    edgeIds.set(e.id, e);
  });
  const targetType = (id) => (nodeIds.has(id) ? 'node' : edgeIds.has(id) ? 'edge' : lineIds.has(id) ? 'line' : null);
  const ctx = { META, err, warn, num, area, isCard, nodeIds, lineIds, edgeIds, unknown, targetType, sc };
  validateNodes(sc, ctx);
  validateEdges(sc, ctx);
  if (!sc.steps.length) err('steps が空');
  sc.steps.forEach((s, i) => validateStep(s, i, sc, ctx));
  if (!errors.length) checkMovedBounds(sc, META, area, err, isCard);
  validateLayout(sc, ctx);
  validateSource(src, new Set([...nodeIds.keys(), ...lineIds.keys(), ...edgeIds.keys()]), allowedHex, err, META.FILLS || []);
  return { errors, warnings };
}

// 場面を読み取る（図の型の置き換えを含む）。図の型のデータの間違いは 1 件ずつ返す（文は「<場面のファイル>: 図 <id>（<型>）: …」で始まる）
function readScene(META, raw, file) {
  try { return { sc: META.normalizeScene(raw, file), errors: [] }; } catch (e) {
    return { sc: null, errors: e && e.name === 'FigureError' ? e.errors : [`${file}: 場面を読み取れない: ${e.message}`] };
  }
}

// ------------------------------------------------------------------ HTML
const jsonForScript = v => JSON.stringify(v).replace(/</g, '\\u003c');
const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function composeHtml(picked, css, engineSrc, EXPLAINER) {
  const scenesJs = picked.map(p => `__addScene(${JSON.stringify(p.file)}, function (SCENES) {\n${p.src.trim()}\n});`).join('\n\n');
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(EXPLAINER.name)}</title>
<style>
${css}
</style>
</head>
<body>
<div id="viewport"><div id="frame"></div></div>
<script>
// ===== 作品の設定（explainer.json とテーマ themes/${EXPLAINER.theme.name}.json。直すときは元のファイルを直して build し直す） =====
var EXPLAINER = ${jsonForScript(EXPLAINER)}; // var にする（window.EXPLAINER として engine が読む。const だと window に載らない）
// ===== 場面（scenes/*.js から埋め込み） =====
const SCENES = [];
function __addScene(file, fn) { const box = []; fn(box); box.forEach(s => SCENES.push(Object.assign({}, s, { __file: file }))); }
${scenesJs}
</script>
<script>
${engineSrc}
</script>
</body>
</html>
`;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const work = resolve(args.work || process.cwd());
  let EXPLAINER;
  try { EXPLAINER = loadExplainer(work, args.theme); } catch (e) { console.error(`エラー: ${e.message}`); process.exit(2); }
  // 声の長さ（voice.mjs が書く narration/timing.json）。エンジンが各ステップを声の分だけ延ばす（{ "02": { "3": 7.4 } }）
  const timingFile = join(work, 'narration', 'timing.json');
  if (existsSync(timingFile)) {
    const t = JSON.parse(readFileSync(timingFile, 'utf8'));
    EXPLAINER.voice = Object.fromEntries(Object.entries(t).map(([k, rows]) => [k, Object.fromEntries(rows.filter(r => r.sec > 0).map(r => [String(r.step), r.sec]))]));
  }
  // エンジンを読めない（engine/figures/ の書きかけの型など）ときは、ファイル名と行を 1 行で出して止める（素のスタックを出さない）
  let META;
  try { META = loadEngineMeta(EXPLAINER); } catch (e) { console.error(`エラー ${e.message}`); process.exit(2); }
  // テーマの色（#rrggbb）と、その短い書き方（#rgb にできるもの）だけを許す
  const allowedHex = new Set(Object.values(EXPLAINER.theme.colors).flatMap(h => {
    const x = h.slice(1).toLowerCase();
    return x[0] === x[1] && x[2] === x[3] && x[4] === x[5] ? [x, x[0] + x[2] + x[4]] : [x];
  }));
  const css = readFileSync(join(SKILL, 'engine', 'engine.css'), 'utf8');
  const engineSrc = readEngine();
  const sceneDir = join(work, 'scenes');
  if (!existsSync(sceneDir)) { console.error(`${sceneDir} が無い（作品のフォルダに scenes/ を置く）`); process.exit(2); }
  const wanted = args.scene ? args.scene.split(',').map(s => s.trim()).filter(Boolean).map(s => s.padStart(2, '0')) : null;
  const files = readdirSync(sceneDir).filter(f => /^\d+.*\.js$/.test(f)).sort();
  const pickedFiles = wanted ? files.filter(f => wanted.includes(META.sceneKey(f))) : files;
  if (wanted) {
    const missing = wanted.filter(k => !pickedFiles.some(f => META.sceneKey(f) === k));
    if (missing.length) { console.error(`場面 ${missing.join(', ')} のファイルが scenes/ に無い`); process.exit(2); }
  }
  if (!pickedFiles.length) { console.error('scenes/ に場面が無い'); process.exit(2); }

  const { picked, errorCount } = readAll(META, pickedFiles, sceneDir, allowedHex);
  if (errorCount && !args.force) {
    console.error(`\nエラー ${errorCount} 件。直してから build する（--force で無理に出力もできる）`);
    process.exit(1);
  }
  const out = resolve(args.out || (wanted ? join(work, 'captures', `scene-${wanted.join('-')}.html`) : join(work, 'explainer.html')));
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, composeHtml(picked, css, engineSrc, EXPLAINER));
  printPlan(META, picked, out, EXPLAINER);
  if (errorCount) console.log(`（--force: エラー ${errorCount} 件のまま出力した）`);
}
// 場面のファイルを 1 つずつ読み、置き換えて検証する。注意とエラーは 1 行ずつ出し、出力する場面と、エラーの数を返す
function readAll(META, pickedFiles, sceneDir, allowedHex) {
  let errorCount = 0;
  const picked = [];
  const keys = new Map();
  pickedFiles.forEach(f => { const k = META.sceneKey(f); if (keys.has(k)) { console.error(`エラー: ${keys.get(k)} と ${f} の場面の番号 ${k} が重なる（ファイル名の先頭の数字を分ける）`); errorCount++; } else keys.set(k, f); });
  for (const file of pickedFiles) {
    let loaded;
    try {
      loaded = loadSceneFile(file, sceneDir);
    } catch (e) {
      console.error(`エラー ${file}: 読み込めない: ${e.message}`);
      errorCount++;
      continue;
    }
    if (loaded.raw.length !== 1) { console.error(`エラー ${file}: SCENES.push が ${loaded.raw.length} 回（1 ファイル 1 場面）`); errorCount++; continue; }
    if (/<\/script|<!--/i.test(loaded.src)) { console.error(`エラー ${file}: </script か <!-- が含まれている（HTML に埋め込めない）`); errorCount++; continue; }
    const { sc, errors: readErrors } = readScene(META, loaded.raw[0], file);
    if (!sc) { readErrors.forEach(m => console.error(`エラー ${m}`)); errorCount += readErrors.length; continue; }
    const { errors, warnings } = validateScene(sc, loaded.src, META, allowedHex);
    warnings.forEach(w => console.warn(`注意 ${file}: ${w}`));
    errors.forEach(e => console.error(`エラー ${file}: ${e}`));
    errorCount += errors.length;
    picked.push({ file, src: loaded.src, sc });
  }
  return { picked, errorCount };
}
// 書き出した HTML の中身（場面と扉の並び・秒数）を出す
function printPlan(META, picked, out, EXPLAINER) {
  const plan = META.layerPlan(picked.map(p => p.sc));
  const doors = plan.layers.filter(x => x.type === 'door').length;
  console.log(`wrote ${relative(process.cwd(), out) || out}（${picked.length} 場面${doors ? `・扉 ${doors}` : ''}・${plan.total.toFixed(1)} 秒（切り替え ${META.T_SCENE} 秒を含む）・テーマ ${EXPLAINER.theme.name}）`);
  plan.layers.forEach(x => {
    const sc = x.sc;
    if (x.type === 'door') console.log(`  ${sc.key}  扉          ${x.dur.toFixed(1).padStart(5)} 秒  「${sc.door.title}」${sc.door.voice ? `（声 ${sc.door.voice} 秒）` : '（声なし）'}`);
    else console.log(`  ${sc.key}  ${String(sc.steps.length).padStart(2)} ステップ  ${sc.dur.toFixed(1).padStart(5)} 秒  ${sc.title || '（カード）'}`);
  });
}

// 直接呼ばれたときだけ main を動かす（別名を通るパスでも。scripts/lib/entry.mjs）
if (isEntry(import.meta.url)) main();
