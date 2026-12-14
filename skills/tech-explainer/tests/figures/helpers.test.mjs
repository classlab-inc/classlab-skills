// 型のテストが共通で使う線の確かめ（tests/helpers/figures.mjs の lineCrossings・assertLinesClear・assertPacketClear）が、
// 横切り・札の近さ・packet の重なりを本当に見つけること。手で置いた箱と線で確かめる。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { engine } from '../helpers/engine.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';
import { edgeGeometries, lineCrossings, assertLinesClear, assertPacketClear, wideLabelW, EDGE_LABEL, PACKET_BOX } from '../helpers/figures.mjs';

const E = engine();
const box = (id, x, y, extra) => ({ id, kind: 'box', x, y, w: 100, h: 60, ...extra });
const A = box('A', 100, 100), B = box('B', 500, 100);
const AB = { id: 'A-B', from: 'A', to: 'B' };

describe('線の確かめ（tests/helpers/figures.mjs）', () => {
  test('線がほかの箱を横切ると lineCrossings に出て、assertLinesClear が止まる', () => {
    const out = { nodes: [A, box('M', 300, 100), B], edges: [AB] };
    assert.deepEqual(lineCrossings(E, out), ['A-B が M を横切る']);
    assert.throws(() => assertLinesClear(E, out), /A-B が M を横切る/);
  });

  test('ほかの箱が線から離れていれば何も出ない', () => {
    const out = { nodes: [A, box('M', 300, 300), B], edges: [AB] };
    assert.deepEqual(lineCrossings(E, out), []);
    assertLinesClear(E, out);
  });

  test('skip で外した箱（プールの枠など）は横切りに数えない', () => {
    const frame = { id: 'F', kind: 'frame', x: 50, y: 50, w: 700, h: 200 };
    const out = { nodes: [frame, A, B], edges: [AB] };
    assert.deepEqual(lineCrossings(E, out), ['A-B が F を横切る']);
    assert.deepEqual(lineCrossings(E, out, { skip: n => n.kind === 'frame' }), []);
  });

  test('線の札は線の真ん中。幅は既定で .elabel の見積もり、labelW で変えられる', () => {
    const out = { nodes: [A, B], edges: [{ ...AB, label: '読む' }] };
    const [g] = edgeGeometries(E, out);
    const w = E.META.textUnits('読む') * EDGE_LABEL.size + EDGE_LABEL.pad;
    assert.equal(g.label.w, w);
    assert.equal(g.label.h, EDGE_LABEL.h);
    assert.ok(Math.abs(g.label.x + g.label.w / 2 - (g.geo.pts[0].x + g.geo.pts[g.geo.pts.length - 1].x) / 2) < 1e-6);
    assert.equal(edgeGeometries(E, out, { labelW: () => 99 })[0].label.w, 99);
  });

  test('線の札が箱に 8px より近いと assertLinesClear が止まる（線は箱を横切らない）', () => {
    const near = box('M', 330, 154, { w: 40, h: 40 }); // 札は y 111〜149。箱の上まで 5px
    const out = { nodes: [A, near, B], edges: [{ ...AB, label: '読む' }] };
    assert.deepEqual(lineCrossings(E, out), []);
    assert.throws(() => assertLinesClear(E, out), /札 A-B と M が近い/);
  });

  test('線がほかの線の札を横切ると lineCrossings に出て、assertLinesClear が止まる（線どうしが交わるだけなら数えない）', () => {
    // A-B の札は線の真ん中（x 約 343・y 111〜149）。C-D は x 350 を縦に通り、A-B の線と札の上を通る
    const C = box('C', 320, 300, { w: 60 }), D = box('D', 320, -100, { w: 60 });
    const out = { nodes: [A, B, C, D], edges: [{ ...AB, label: '読む' }, { id: 'C-D', from: 'C', to: 'D', fromSide: 't', toSide: 'b' }] };
    assert.deepEqual(lineCrossings(E, out), ['C-D が 札 A-B を横切る']);
    assert.throws(() => assertLinesClear(E, out), /C-D が 札 A-B を横切る/);
    const noLabel = { ...out, edges: [AB, out.edges[1]] };
    assert.deepEqual(lineCrossings(E, noLabel), []);
  });

  test('2 本の線の札が 8px より近いと assertLinesClear が「札 … と … が近い」で止まる', () => {
    // A-B の札は y 111〜149。E-F の線は y 173 で、札は y 154〜192（あいだ 5px）。箱どうしは左右に離す
    const Ebox = box('E', -300, 143), F = box('F', 900, 143);
    const out = { nodes: [A, B, Ebox, F], edges: [{ ...AB, label: '読む' }, { id: 'E-F', from: 'E', to: 'F', label: '書く' }] };
    assert.deepEqual(lineCrossings(E, out).filter(s => s.includes('札')), []);
    assert.throws(() => assertLinesClear(E, out), /札 A-B と E-F が近い/);
  });

  test('短い線の packet は、動きの 1/3・2/3 で端の箱に重なり、assertPacketClear が止まる', () => {
    const short = { nodes: [A, box('B', 260, 100)], edges: [AB] };
    assert.throws(() => assertPacketClear(E, short, ['A-B'], PACKET_BOX.icon), /packet（線 A-B・0\.148）が A に重なる/);
    assertPacketClear(E, { nodes: [A, B], edges: [AB] }, ['A-B'], PACKET_BOX.icon);
  });

  // 型のテストが自分で持っていた「線と箱のへだたり」（gitgraph の札の分 24px・erd と hierarchy の厚みの所）を、共通の clear で見る
  test('clear を書くと、線がほかの箱の外形から clear px より近いと lineCrossings に出る（横切らなくても）', () => {
    const M = box('M', 300, 140, { w: 40, h: 40 }); // A-B の線は y 130 を横に通る。M の上の端は線の 10px 下
    const out = { nodes: [A, M, B], edges: [AB] };
    assert.deepEqual(lineCrossings(E, out), []);
    assert.deepEqual(lineCrossings(E, out, { clear: 24 }), ['A-B が M に近い（24px 以上離す）']);
    assert.deepEqual(lineCrossings(E, out, { clear: 8 }), []);
    assert.deepEqual(lineCrossings(E, out, { clear: 24, skip: n => n.id === 'M' }), []);
    assert.throws(() => assertLinesClear(E, out, { clear: 24 }), /A-B が M に近い/);
    assertLinesClear(E, out, { clear: 8 });
  });

  test('clear は箱の厚み（右下に DEPTH px）も外形に含める（厚みの所を通る線は、横切りの見方では出ない）', () => {
    const depth = E.META.DEPTH.on ? E.META.DEPTH.size : 0;
    assert.ok(depth >= 4, `テストの前提: 厚みがある（${depth}px）`);
    const M = box('M', 300, 130 - 40 - depth / 2, { w: 40, h: 40 }); // 下の端は線の depth/2 上。厚みを含めると線にかかる
    const out = { nodes: [A, M, B], edges: [AB] };
    assert.deepEqual(lineCrossings(E, out), []);
    assert.deepEqual(lineCrossings(E, out, { clear: 1 }), ['A-B が M に近い（1px 以上離す）']);
  });
});

// 札の大きさの見積もりは、engine.css の .elabel（描く大きさ）と engine/figures.js の ELABEL（build の見張り）と同じ数でなければならない。
// どれかを変えて片方だけ残ると、テストは通るのに check で札が重なる（逆もある）。ここで突き合わせる
describe('札の大きさ（EDGE_LABEL）が engine と同じ', () => {
  const read = f => readFileSync(join(SKILL, 'engine', f), 'utf8');
  const px = (rule, prop) => { const m = new RegExp(`(?:^|[;\\s])${prop}:\\s*([\\d.]+)px`).exec(rule); return m ? Number(m[1]) : NaN; };

  test('engine.css の .elabel（字の大きさ・高さ・左右の余白と縁）', () => {
    const rule = /\.elabel\s*\{([^}]*)\}/.exec(read('engine.css'))[1];
    const padX = Number((/padding:\s*[\d.]+(?:px)?\s+([\d.]+)px/.exec(rule) || [])[1]);
    assert.equal(px(rule, 'font-size'), EDGE_LABEL.size, '.elabel の font-size');
    assert.equal(px(rule, 'height'), EDGE_LABEL.h, '.elabel の height');
    assert.equal(2 * padX + 2 * px(rule, 'border'), EDGE_LABEL.pad, '.elabel の左右の padding と border');
  });

  test('engine/figures.js の ELABEL（build の札の見張り）', () => {
    const m = /const ELABEL = \{ size: (\d+), pad: (\d+), h: (\d+) \}/.exec(read('figures.js'));
    assert.ok(m, 'figures.js に ELABEL が見つからない');
    assert.deepEqual(m.slice(1).map(Number), [EDGE_LABEL.size, EDGE_LABEL.pad, EDGE_LABEL.h]);
  });

  test('wideLabelW は英大文字の分の余裕（EDGE_LABEL.slack）を足した幅（flowchart・swimlane の型の見積もりと同じ）', () => {
    const w = wideLabelW(E.META)('いいえ');
    assert.equal(w, Math.ceil(E.META.textUnits('いいえ') * EDGE_LABEL.size + EDGE_LABEL.pad + EDGE_LABEL.slack));
    assert.ok(EDGE_LABEL.slack > 0);
  });
});
