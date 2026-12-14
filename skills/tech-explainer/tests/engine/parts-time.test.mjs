// 第 3 回の部品のテスト: 帯（kind: 'span'。始まりと終わりがある棒が伸びる）・半透明の円（translucent）・重なってよい印（overlap）。
// 見た目は check（DOM）と静止画で確かめる。ここは DOM を使わない計算（帯の形と色・円の塗り・印の判定）と、build の値の検査を見る。
// どの部品も「書いたときだけ効く」: 書かない箱は今と同じ値になること（回帰）も見る。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { engine, plain } from '../helpers/engine.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';

const { META, EP, ctx } = engine();
const ND = EP.nodes, SH = EP.shapes, LIB = EP.lib;
const C = c => LIB.rgbStr(c);
const mix = (a, b, p) => C(LIB.mixColor(a, b, p));
const span = extra => ({ id: 's', kind: 'span', x: 200, y: 400, w: 600, h: 20, ...extra });
const circle = extra => ({ id: 'c', kind: 'box', shape: 'circle', x: 200, y: 300, w: 300, h: 300, ...extra });
const LOOK = SH.GEOM_LOOK;

describe('帯（span）: 種類と動き', () => {
  test('kind に span があり、grow で伸びる（GROWABLE）', () => {
    assert.ok(META.KINDS.includes('span'));
    assert.ok(EP.motion.GROWABLE.includes('span'));
  });
  test('横長は左から右へ、縦長は上から下へ伸びる（g は 0〜1）', () => {
    assert.deepEqual(plain(SH.spanGeom(span(), 0.5)), { x: 0, y: 0, w: 300, h: 20, r: 10 });
    assert.deepEqual(plain(SH.spanGeom(span({ w: 4, h: 200 }), 0.25)), { x: 0, y: 0, w: 4, h: 50, r: 2 });
    assert.equal(SH.spanGeom(span(), 0).w, 0);
    assert.equal(SH.spanGeom(span(), 1.3).w, 600, '行き過ぎ（ease back）でも枠の外へ出さない');
  });
  test('角の丸みは短い辺の半分（上限 16px）。radius で変えられる', () => {
    assert.equal(SH.spanGeom(span({ h: 64 }), 1).r, 16);
    assert.equal(SH.spanGeom(span({ h: 64, radius: 4 }), 1).r, 4);
  });
});

describe('帯（span）: 色', () => {
  test('塗りの既定は accent。fill で選べ、状態で塗りを変えない（plain・done・next・back）', () => {
    ['plain', 'done', 'next', 'back'].forEach(s => {
      assert.equal(C(SH.spanPaint(span(), LOOK[s]).fill), C('accent'), s);
      assert.equal(C(SH.spanPaint(span({ fill: 'ink' }), LOOK[s]).fill), C('ink'), s);
    });
    assert.equal(C(SH.spanPaint(span({ fill: 'warnTint' }), LOOK.plain).fill), mix('warn', 'white', 0.75));
  });
  test('idle は白に寄せて灰の点線の縁、active は濃紺の縁と光', () => {
    const idle = SH.spanPaint(span({ fill: 'ink' }), LOOK.idle);
    assert.equal(C(idle.fill), mix('ink', 'white', SH.SPAN.idleFade));
    assert.equal(idle.edge, 1);
    assert.equal(C(idle.stroke), C('gray'));
    assert.ok(idle.dash);
    const act = SH.spanPaint(span(), LOOK.active);
    assert.equal(act.glow, 1);
    assert.equal(act.edge, 1);
    assert.equal(C(act.stroke), C('ink'));
    assert.equal(SH.spanPaint(span(), LOOK.plain).edge, 0, 'plain は縁を描かない');
  });
  test('dotted は塗らずに点線（真ん中の線。太さは短い辺）', () => {
    const p = SH.spanPaint(span({ dotted: true, fill: 'muted' }), LOOK.plain);
    assert.equal(p.line, true);
    assert.equal(C(p.lineColor), C(ND.paintColor('muted')));
  });
  test('ほかの図形（矢印・弧・棒）の見た目の表は今のまま（足したのは idl だけ）', () => {
    assert.deepEqual(plain(LOOK.active), { col: 'accent', neg: 'warn', out: 1, fg: 'ink', fill: 1, idl: 0 });
    assert.deepEqual(plain(LOOK.idle), { col: 'gray', neg: 'gray', out: 0, fg: 'gray', fill: 0, idl: 1 });
  });
});

describe('塗りの名前 warnTint（警告の色を白に 7.5 割寄せた帯の塗り）', () => {
  test('FILLS にあり、箱にも使える', () => {
    assert.ok(ND.FILLS.includes('warnTint'));
    assert.equal(C(ND.paintColor('warnTint')), mix('warn', 'white', 0.75));
  });
});

describe('半透明の円（translucent）', () => {
  test('塗りは書いた色（既定 accent）を半透明に、厚みは付けない', () => {
    const p = ND.paintOf(circle({ translucent: true, fill: 'gray' }), ND.LOOK.plain);
    assert.equal(C(p.fill), C('gray'));
    assert.equal(p.alpha, ND.TRANSLUCENT.alpha);
    assert.equal(C(ND.paintOf(circle({ translucent: true }), ND.LOOK.plain).fill), C('accent'));
    assert.equal(ND.hasDepth(circle({ translucent: true })), false);
  });
  test('plain は縁を描かず、idle は点線の縁（塗りは薄く）、active は縁と光', () => {
    const plainP = ND.paintOf(circle({ translucent: true }), ND.LOOK.plain);
    assert.equal(plainP.edge, 0);
    const idle = ND.paintOf(circle({ translucent: true }), ND.LOOK.idle);
    assert.equal(idle.edge, 1);
    assert.ok(idle.alpha < plainP.alpha);
    const act = ND.paintOf(circle({ translucent: true }), ND.LOOK.active);
    assert.equal(act.edge, 1);
    assert.ok(act.alpha > plainP.alpha);
  });
  test('書かない箱は今のまま（alpha・edge を持たない）', () => {
    const p = ND.paintOf(circle(), ND.LOOK.plain);
    assert.equal(p.alpha, undefined);
    assert.equal(p.edge, undefined);
    assert.equal(ND.hasDepth(circle()), true);
  });
});

describe('重なってよい印（overlap・translucent）', () => {
  test('inspect と build の重なりの検査から外す印', () => {
    const free = ctx.EP_INSPECT.free;
    assert.equal(free({ kind: 'box', overlap: true }), true);
    assert.equal(free(circle({ translucent: true })), true);
    assert.equal(free(circle()), false);
    assert.ok(META.KEYS.node.includes('overlap') && META.KEYS.node.includes('translucent') && META.KEYS.node.includes('dotted'));
  });
});

// ---------------------------------------------------------------- build の値の検査（一時の作品で build する）
function buildNodes(nodesSrc, steps) {
  const dir = mkdtempSync(join(tmpdir(), 'te-parts-'));
  try {
    mkdirSync(join(dir, 'scenes'));
    writeFileSync(join(dir, 'explainer.json'), JSON.stringify({ name: 'テスト', theme: 'tech', total: 9 }));
    writeFileSync(join(dir, 'scenes', '01-x.js'), `SCENES.push({ no: 1, title: '見出し', nodes: [${nodesSrc}], steps: ${steps || "[{ caption: '字幕です。' }]"} });\n`);
    return spawnSync(process.execPath, [join(SKILL, 'scripts', 'build.mjs'), dir, '--out', join(dir, 'out.html')], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const SP = "{ id: 's', kind: 'span', x: 200, y: 400, w: 600, h: 20";
describe('build: 帯と半透明の円の値', () => {
  test('帯は grow・pop・ripple に使え、エラーにならない', () => {
    const r = buildNodes(`${SP}, fill: 'ink' }`, "[{ caption: '伸びます。', motion: [{ do: 'grow', on: 's' }, { do: 'ripple', on: 's', at: 1 }] }]");
    assert.equal(r.status, 0, r.stderr + r.stdout);
  });
  test('帯の fill・dotted の間違い', () => {
    const r = buildNodes(`${SP}, fill: 'pink' }`);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr + r.stdout, /ノード s: fill は/);
    const d = buildNodes(`${SP}, dotted: 'yes' }`);
    assert.notEqual(d.status, 0);
    assert.match(d.stderr + d.stdout, /dotted は true か false/);
  });
  test('translucent は shape: circle の箱だけ', () => {
    const r = buildNodes("{ id: 'c', kind: 'box', x: 200, y: 300, w: 300, h: 300, translucent: true }");
    assert.notEqual(r.status, 0);
    assert.match(r.stderr + r.stdout, /translucent は shape: 'circle'/);
  });
  test('半透明の円・overlap の箱は、ほかの箱と重なっても注意を出さない', () => {
    const nodes = "{ id: 'a', kind: 'box', shape: 'circle', x: 200, y: 300, w: 300, h: 300, translucent: true, fill: 'gray' }, " +
      "{ id: 'b', kind: 'box', shape: 'circle', x: 400, y: 300, w: 300, h: 300, translucent: true }, " +
      "{ id: 'g', kind: 'span', x: 300, y: 300, w: 4, h: 300, overlap: true, dotted: true }";
    const r = buildNodes(nodes);
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.doesNotMatch(r.stderr + r.stdout, /箱が重なる/);
  });
});
