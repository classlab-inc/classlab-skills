// 第 2 回で足した線の部品（L1〜L7）と旗の形（B4 の形の計算）のテスト。仕様は作った人の作業メモ「型の直し-元に合わせる-仕様」の「2. エンジンに足す部品」（公開していない。決まりは engine/figures/README.md）。
//   L1 tone（線の色を固定・active は外に光）・L2 weight（thin 2px・lane 管）・L3 labelPos・labelSeg（線の横の札）・L4 fromEnd・toEnd（端の記号）・
//   L5 curve（弧）・L6 fromSide・toSide の 'c'（箱の真ん中）・L7 font: 'mono'（札の字）・B4 shape: 'flag'（旗の形の計算）
// どれも「書いたときだけ効く」ので、書かない線（今までの線）の形と見た目が変わらないことも見る。
// 描き方（edges.js）は小さな偽の DOM（setAttribute・style を記録するだけ）を vm に入れて確かめる。本当の見た目は check と静止画で見る
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, plain, scene, SCENE_FILE } from '../helpers/engine.mjs';
import { edgeGeometries, EDGE_LABEL, EDGE_LABEL_SIDE } from '../helpers/figures.mjs';
import { validateScene } from '../../scripts/build.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const E = engine();
const { META, EP, ctx } = E;
const LIB = EP.lib, ED = EP.edges;
// 偽の DOM（buildEdge が作る要素の属性と style を記録する。offsetWidth・offsetHeight は札の大きさの代わり）
function fakeNode(tag) {
  return {
    tag, attrs: {}, style: {}, children: [], className: '', innerHTML: '', offsetWidth: 80, offsetHeight: 28,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; },
    appendChild(c) { this.children.push(c); return c; },
  };
}
ctx.document = { createElement: t => fakeNode(t), createElementNS: (ns, t) => fakeNode(t) };

const A = { id: 'a', kind: 'box', x: 100, y: 300, w: 200, h: 100 };
const B = { id: 'b', kind: 'box', x: 600, y: 300, w: 200, h: 100 };
const BY = { a: A, b: B };
const geoOf = (e, by = BY) => plain(LIB.edgeGeometry({ from: 'a', to: 'b', ...e }, by));
const rgb = role => `rgb(${LIB.THEME.rgb[role].join(',')})`;
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
// path の d（M x y L x y …）の点
const ptsOfD = d => Array.from(d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)).map(m => ({ x: Number(m[1]), y: Number(m[2]) }));

const build = e => ED.buildEdge({ id: 'e', from: 'a', to: 'b', ...e }, BY);
// paintEdge の f（engine.js の renderEdges が渡すもの）。既定は「前も今も plain で出ている」止まった姿
const paint = (ref, f) => ED.paintEdge(ref, ref.e, { sa: 'plain', sb: 'plain', rdA: 0, rdB: 0, va: true, oa: 1, ob: 1, p: 1, pDraw: 1, past: true, grown: false, ...f });
const STAY = { sa: 'active', sb: 'active' };
const GROW_IN = d => ({ sa: 'plain', sb: 'plain', va: false, oa: 0, ob: 1, grown: true, pDraw: d }); // hidden の線を plain にして grow（reveal）

describe('線の部品: 書ける項目と値', () => {
  test('線の項目 tone・weight・labelPos・labelSeg・fromEnd・toEnd・curve・font、箱の項目 fill・tone・ring・font・aside・tagTone・radius・stack', () => {
    ['tone', 'weight', 'labelPos', 'labelSeg', 'fromEnd', 'toEnd', 'curve', 'font', 'headTone'].forEach(k => assert.ok(META.KEYS.edge.includes(k), `edge.${k}`));
    ['fill', 'tone', 'ring', 'font', 'aside', 'tagTone', 'radius', 'stack'].forEach(k => assert.ok(META.KEYS.node.includes(k), `node.${k}`));
  });

  test('kind に table、線の端に c（箱の真ん中）、形に flag（旗）', () => {
    assert.ok(META.KINDS.includes('table'));
    assert.ok(META.SIDES.includes('c'));
    assert.deepEqual(plain(META.SHAPES), ['circle', 'diamond', 'cylinder', 'flag', 'trapezoid', 'trapezoid-down', 'open']); // 台形は funnel・pyramid の段（tests/engine/trapezoid.test.mjs）、open は dfd の保管所（open-store.test.mjs）
  });

  test('値の一覧（build が知らない値をエラーにする）', () => {
    assert.deepEqual(plain(META.EDGE_TONES), ['gray', 'accent', 'ink', 'warn', 'muted']);
    assert.deepEqual(plain(META.EDGE_WEIGHTS), ['thin', 'lane']);
    assert.deepEqual(plain(META.END_MARKS), ['one', 'many']);
    assert.deepEqual(plain(META.EDGE_POS), ['above', 'below', 'left', 'right', 'on']);
    // 箱の塗り・輪郭の色は、描く nodes.js の一覧と同じ（仕様の 5 色に、Git のツリーの段の色 warn と既定の white を足したもの）
    assert.deepEqual(plain(META.FILLS), plain(EP.nodes.FILLS));
    ['ink', 'gray', 'accent', 'accentTint', 'grayTint', 'warn', 'muted'].forEach(c => assert.ok(META.FILLS.includes(c), `fill ${c}`));
    assert.deepEqual(plain(META.NODE_TONES), ['warn', 'gray', 'muted']);
    assert.deepEqual(plain(META.FONTS), ['mono']);
  });
});

describe('L6: 線の端を箱の真ん中に（fromSide・toSide の c）', () => {
  test('c の端は箱の真ん中（gap は効かない）。もう一方の端は今までどおり', () => {
    const g = geoOf({ toSide: 'c', arrow: 'none' });
    assert.deepEqual(g.pts[g.pts.length - 1], { x: 700, y: 350 });
    assert.deepEqual(g.pts[0], geoOf({ arrow: 'none' }).pts[0]);
    assert.deepEqual(geoOf({ fromSide: 'c', arrow: 'none' }).pts[0], { x: 200, y: 350 });
  });

  test('via があっても c の端は真ん中（via の高さにそろえない）', () => {
    const g = geoOf({ toSide: 'c', arrow: 'none', via: [[400, 350], [650, 200]] });
    assert.deepEqual(g.pts[g.pts.length - 1], { x: 700, y: 350 });
  });
});

describe('L5: 弧（curve）', () => {
  const T = { fromSide: 't', toSide: 't', arrow: 'none' };

  test('2 次ベジェを 24 区間の折れ線に。両端は辺の点、頂点は弦の真ん中から curve px、進む向きの左（左→右なら上）', () => {
    const g = geoOf({ ...T, curve: 60 });
    assert.equal(g.pts.length, 25);
    assert.deepEqual(g.pts[0], { x: 200, y: 290 });
    assert.deepEqual(g.pts[24], { x: 700, y: 290 });
    assert.ok(near(g.pts[12].x, 450) && near(g.pts[12].y, 230), JSON.stringify(g.pts[12]));
    assert.ok(g.pts.every(p => p.y <= 290 + 1e-6), '上にふくらむ');
  });

  test('右→左の線は、curve が正なら下にふくらむ。負なら逆', () => {
    const back = plain(LIB.edgeGeometry({ from: 'b', to: 'a', fromSide: 'b', toSide: 'b', arrow: 'none', curve: 50 }, BY));
    assert.ok(near(back.pts[12].y, 410 + 50), `下へ（${back.pts[12].y}）`); // 下の辺の点は y 400＋gap 10
    const neg = geoOf({ ...T, curve: -40 });
    assert.ok(near(neg.pts[12].y, 290 + 40));
  });

  test('矢印は弧の終わりの向き。線は弧に沿って矢印の分だけ短い', () => {
    const full = geoOf({ ...T, curve: 60 }), g = geoOf({ fromSide: 't', toSide: 't', curve: 60 });
    assert.ok(g.arrow.startsWith('700,290 '), g.arrow);
    assert.ok(near(full.len - g.len, LIB.ARROW_L - 4, 0.01), `短くなる長さ ${full.len - g.len}`);
    const last = g.pts[g.pts.length - 1];
    assert.ok(last.x < 700 && last.y < 290, '終わりの点は弧の上（右上がりの手前）');
  });

  test('curve を書かない線の形は今までどおり（d・長さ・矢印）', () => {
    const before = geoOf({}), withZero = geoOf({ curve: undefined });
    assert.deepEqual(withZero, before);
    assert.equal(before.pts.length, 2);
  });
});

describe('L4: 線の端の記号（fromEnd・toEnd）', () => {
  test('one は端から 16px の所に線を横切る 28px の短い線', () => {
    const g = geoOf({ arrow: 'none', toEnd: 'one' });
    const end = g.pts[g.pts.length - 1];
    const p = ptsOfD(g.endTo);
    assert.equal(p.length, 2);
    p.forEach(q => assert.ok(near(q.x, end.x - 16, 0.05)));
    assert.ok(near(Math.abs(p[0].y - p[1].y), 28, 0.05));
    assert.ok(near((p[0].y + p[1].y) / 2, end.y, 0.05));
  });

  test('many は端から 28px の 1 点から 3 本（真ん中と ±16px）に開いて端に着く（カラスの足）', () => {
    const g = geoOf({ arrow: 'none', fromEnd: 'many' });
    const s = g.pts[0], p = ptsOfD(g.endFrom);
    const apex = p.filter((q, i) => i % 2 === 0), tips = p.filter((q, i) => i % 2 === 1);
    apex.forEach(q => assert.ok(near(q.x, s.x + 28, 0.05) && near(q.y, s.y, 0.05), JSON.stringify(q)));
    assert.deepEqual(tips.map(q => Math.round(q.y - s.y)).sort((a, b) => a - b), [-16, 0, 16]);
    tips.forEach(q => assert.ok(near(q.x, s.x, 0.05)));
  });

  test('書かない線には記号が無い', () => {
    const g = geoOf({});
    assert.equal(g.endFrom, undefined);
    assert.equal(g.endTo, undefined);
  });

  test('記号は線と同じ色。始まりの記号は伸び始めに、終わりの記号は伸びきる直前に出る', () => {
    const ref = build({ arrow: 'none', fromEnd: 'one', toEnd: 'many' });
    paint(ref, GROW_IN(0.05));
    assert.equal(ref.marks.from.b.attrs.opacity, '0.500');
    assert.equal(ref.marks.to.b.attrs.opacity, '0.000');
    paint(ref, GROW_IN(0.925));
    assert.equal(ref.marks.to.b.attrs.opacity, '0.500');
    paint(ref, { sa: 'idle', sb: 'idle' });
    assert.equal(ref.marks.to.b.attrs.stroke, rgb('gray'));
    assert.equal(ref.marks.to.b.attrs.stroke, ref.base.attrs.stroke);
  });
});

describe('L3: 線の横の札（labelPos・labelSeg）', () => {
  const G = geoOf({ arrow: 'none' }); // (310,350) → (590,350)

  test('既定（on）の場所は今までの anchorEdge と同じ（線の長さの真ん中）', () => {
    const e = { label: '読む' };
    const p = plain(LIB.labelPlace(G, e));
    assert.deepEqual([p.x, p.y, p.tx, p.ty], plain(LIB.anchorEdge(G, 'on', 0.5)));
    assert.equal(p.at, 0.5);
  });

  test('above・below・left・right は線から 26px 離す（packet の高さの半分 22＋4）', () => {
    const at = pos => plain(LIB.labelPlace(G, { label: 'x', labelPos: pos }));
    assert.deepEqual(at('above'), { x: 450, y: 324, tx: -50, ty: -100, at: 0.5 });
    assert.deepEqual(at('below'), { x: 450, y: 376, tx: -50, ty: 0, at: 0.5 });
    assert.deepEqual(at('left'), { x: 424, y: 350, tx: -100, ty: -50, at: 0.5 });
    assert.deepEqual(at('right'), { x: 476, y: 350, tx: 0, ty: -50, at: 0.5 });
  });

  test('labelSeg は区間の番号（0 から。−1＝最後）。その区間の真ん中に置き、at は線の長さの割合', () => {
    const g = { pts: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 300 }] };
    const first = plain(LIB.labelPlace(g, { label: 'x', labelSeg: 0, labelPos: 'above' }));
    assert.deepEqual(first, { x: 50, y: -26, tx: -50, ty: -100, at: 50 / 400 });
    const last = plain(LIB.labelPlace(g, { label: 'x', labelSeg: -1, labelPos: 'right' }));
    assert.deepEqual(last, { x: 126, y: 150, tx: 0, ty: -50, at: 250 / 400 });
  });

  test('札の四角（labelBox）: 大きさを渡すと、置き場所から四角を返す', () => {
    assert.deepEqual(plain(LIB.labelBox(G, { label: 'x', labelPos: 'above' }, { w: 60, h: 28 })), { x: 420, y: 296, w: 60, h: 28 });
    assert.deepEqual(plain(LIB.labelBox(G, { label: 'x' }, { w: 60, h: 38 })), { x: 420, y: 331, w: 60, h: 38 });
  });

  test('札の所で packet を消すのは on の札だけ（isOnLabel。check が札を通る時刻を撮るのも同じ）', () => {
    assert.equal(LIB.isOnLabel({ label: 'x' }), true);
    assert.equal(LIB.isOnLabel({ label: 'x', labelPos: 'on' }), true);
    assert.equal(LIB.isOnLabel({ label: 'x', labelPos: 'above' }), false);
    assert.equal(LIB.isOnLabel({}), false);
  });

  test('横の札は class「elabel side」。線が札の場所まで伸びてから、進み 0.15 のあいだに出る（時刻だけで決まる）', () => {
    const ref = build({ arrow: 'none', label: '読む', labelPos: 'above' });
    assert.equal(ref.lab.className, 'elabel side');
    paint(ref, GROW_IN(0.45));
    assert.equal(ref.lab.style.opacity, '0.000');
    paint(ref, GROW_IN(0.575));
    assert.equal(ref.lab.style.opacity, '0.500');
    paint(ref, GROW_IN(0.7));
    assert.equal(ref.lab.style.opacity, '1.000');
  });

  test('線の終わりの近くの札も、伸びきるまでに出きる', () => {
    const ref = build({ arrow: 'none', label: '読む', labelPos: 'above', via: [[570, 350]], labelSeg: -1 }); // 札の場所は線の 96%
    paint(ref, GROW_IN(1));
    assert.equal(ref.lab.style.opacity, '1.000');
  });

  test('on の札（今までの札）は class「elabel」で、線の不透明度のまま（伸びを待たない）', () => {
    const ref = build({ arrow: 'none', label: '読む' });
    assert.equal(ref.lab.className, 'elabel');
    paint(ref, GROW_IN(0.1));
    assert.equal(ref.lab.style.opacity, '1.000');
  });

  test('札の見積もり: 横の札は「字の幅（24px）＋縁取り 8px」・高さ 32px（tests/helpers の edgeGeometries と build の見張りが使う）', () => {
    assert.deepEqual(plain(LIB.SIDE_LABEL), { size: 24, pad: 8, h: 32, off: 26 });
    assert.deepEqual({ ...EDGE_LABEL_SIDE }, { size: 24, pad: 8, h: 32 });
    const out = { nodes: [A, B], edges: [{ id: 'e', from: 'a', to: 'b', arrow: 'none', label: '読む', labelPos: 'below' }] };
    const [g] = edgeGeometries(E, out);
    const w = META.textUnits('読む') * 24 + 8;
    assert.deepEqual(plain(g.label), { x: 450 - w / 2, y: 376, w, h: 32 });
    const on = edgeGeometries(E, { ...out, edges: [{ ...out.edges[0], labelPos: undefined }] })[0];
    assert.equal(on.label.h, EDGE_LABEL.h);
  });
});

// 横の札の大きさの見積もり（lib.js の SIDE_LABEL）は、描く大きさ（engine.css の .elabel.side）と同じでなければならない。
// 片方だけ変えると、build の見張りとテストは通るのに check で札が重なる（逆もある）。ここで突き合わせる
describe('L3: 横の札の大きさが engine.css と同じ', () => {
  const css = readFileSync(join(SKILL, 'engine', 'engine.css'), 'utf8');
  const ruleOf = sel => { const m = new RegExp(`(?:^|\\n)${sel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`).exec(css); return m ? m[1] : ''; };
  const px = (rule, prop) => { const m = new RegExp(`(?:^|[;\\s])${prop}:\\s*([\\d.]+)px`).exec(rule); return m ? Number(m[1]) : NaN; };

  test('.elabel.side の高さ・左右の余白・字の大きさ（24px。丸札の .elabel は 21px のまま）・枠なし', () => {
    const side = ruleOf('.elabel.side'), base = ruleOf('.elabel');
    assert.ok(side, 'engine.css に .elabel.side が無い');
    assert.equal(px(side, 'height'), LIB.SIDE_LABEL.h);
    const padX = Number((/padding:\s*[\d.]+(?:px)?\s+([\d.]+)px/.exec(side) || [])[1]);
    assert.equal(2 * padX, LIB.SIDE_LABEL.pad);
    assert.equal(Number.isNaN(px(side, 'font-size')) ? px(base, 'font-size') : px(side, 'font-size'), LIB.SIDE_LABEL.size);
    assert.match(side, /border:\s*none/);
  });
});

describe('L7: 札の字を等幅に（font: mono）', () => {
  test('札の字がテーマの mono になる。書かない札は書体を変えない', () => {
    assert.equal(build({ label: 'HTTPS', font: 'mono' }).lab.style.fontFamily, 'var(--mono)');
    assert.equal(build({ label: 'HTTPS' }).lab.style.fontFamily, undefined);
  });

  test('等幅の字の幅の見積もり monoUnits は半角 0.6 字（textUnits の値は変えない）', () => {
    assert.ok(near(LIB.monoUnits('abc'), 1.8));
    assert.equal(LIB.monoUnits('あい'), 2);
    assert.equal(LIB.textUnits('abc'), 1.5);
    assert.ok(near(LIB.labelUnits({ label: 'abc', font: 'mono' }), 1.8));
    assert.equal(LIB.labelUnits({ label: 'abc' }), 1.5);
  });
});

describe('L1: 線の色を固定する（tone）', () => {
  test('どの状態でも線の色は tone のまま。idle・next・problem の点線と ✕ は今のまま効く', () => {
    const ref = build({ tone: 'gray' });
    [['plain', 'none'], ['done', 'none'], ['idle', '12 10'], ['next', '12 10'], ['problem', '12 10']].forEach(([s, dash]) => {
      paint(ref, { sa: s, sb: s });
      assert.equal(ref.base.attrs.stroke, rgb('gray'), s);
      assert.equal(ref.base.attrs['stroke-dasharray'], dash, s);
    });
    assert.equal(ref.xg.attrs.opacity, '1.000', 'problem の ✕');
  });

  test('active は線の色のまま、外に淡い光（accent・線の太さ＋16px・不透明度 0.45）', () => {
    const ref = build({ tone: 'warn', arrow: 'none' });
    paint(ref, STAY);
    assert.equal(ref.glow.attrs.stroke, LIB.THEME.hex.accent);
    assert.equal(ref.glow.attrs['stroke-width'], String(3 + 16));
    assert.equal(ref.glow.attrs.opacity, '0.450');
    assert.equal(ref.aIn.attrs.stroke, LIB.THEME.hex.warn);
    assert.equal(ref.aIn.attrs.opacity, '1.000');
    assert.equal(ref.base.attrs.opacity, '0.000');
  });

  test('光と線は一緒に伸びる（grow・trace の線）', () => {
    const ref = build({ tone: 'accent', arrow: 'none' });
    paint(ref, { sa: 'plain', sb: 'active', va: false, oa: 0, ob: 1, pDraw: 0.5 });
    const off = ref.aIn.attrs['stroke-dashoffset'];
    assert.equal(ref.glow.attrs['stroke-dashoffset'], off);
    assert.ok(Math.abs(Number(off) - ref.geo.len / 2) < 0.1);
  });

  test('tone を書かない線は今のまま（状態で色が変わる。active は濃紺 9px と水色 6px が伸びる。光は無い）', () => {
    const ref = build({});
    assert.equal(ref.glow, null, '光は無い');
    assert.deepEqual(ref.g.children.map(c => c.tag), ['path', 'polygon', 'path', 'path', 'polygon', 'g']);
    assert.deepEqual([ref.aOut.attrs.stroke, ref.aOut.attrs['stroke-width'], ref.aIn.attrs.stroke, ref.aIn.attrs['stroke-width']],
      [LIB.THEME.hex.ink, '9', LIB.THEME.hex.accent, '6']);
    paint(ref, { sa: 'idle', sb: 'idle' });
    assert.equal(ref.base.attrs.stroke, rgb('gray'));
    paint(ref, {});
    assert.equal(ref.base.attrs.stroke, rgb('ink'));
    assert.equal(ref.base.attrs['stroke-width'], '3');
  });
});

describe('L2: 線の太さ（weight）', () => {
  test('thin は 2px の 1 本（色は状態のまま）', () => {
    const ref = build({ weight: 'thin', arrow: 'none' });
    paint(ref, {});
    assert.equal(ref.base.attrs['stroke-width'], '2');
    assert.equal(ref.base.attrs.stroke, rgb('ink'));
    assert.equal(ref.rim, null, '縁は無い');
  });

  test('thin と tone gray（スイムレーンの区切り）は、状態で変わらない灰の 2px', () => {
    const ref = build({ weight: 'thin', tone: 'gray', arrow: 'none' });
    ['plain', 'done', 'active'].forEach(s => { paint(ref, { sa: s, sb: s }); });
    paint(ref, {});
    assert.equal(ref.base.attrs.stroke, rgb('gray'));
    assert.equal(ref.base.attrs['stroke-width'], '2');
  });

  test('lane は縁 ink 12px＋芯 8px（tone の色）の管。active では縁を 16px に、光は 16＋16px', () => {
    const ref = build({ weight: 'lane', tone: 'gray', arrow: 'none' });
    paint(ref, {});
    assert.deepEqual([ref.rim.attrs.stroke, ref.rim.attrs['stroke-width']], [LIB.THEME.hex.ink, '12']);
    assert.deepEqual([ref.base.attrs.stroke, ref.base.attrs['stroke-width']], [rgb('gray'), '8']);
    assert.deepEqual([ref.aOut.attrs.stroke, ref.aOut.attrs['stroke-width']], [LIB.THEME.hex.ink, '16']);
    assert.deepEqual([ref.aIn.attrs.stroke, ref.aIn.attrs['stroke-width']], [LIB.THEME.hex.gray, '8']);
    assert.equal(ref.glow.attrs['stroke-width'], '32');
    const order = ref.g.children;
    assert.ok(order.indexOf(ref.glow) < order.indexOf(ref.rim) && order.indexOf(ref.rim) < order.indexOf(ref.base), '光 → 縁 → 芯の順に重ねる');
  });

  test('lane の芯は tone を省くと ink', () => {
    const ref = build({ weight: 'lane', arrow: 'none' });
    paint(ref, {});
    assert.equal(ref.base.attrs.stroke, rgb('ink'));
  });

  test('lane が伸びるとき、縁と芯は同じ長さで伸びる（reveal の grow）', () => {
    const ref = build({ weight: 'lane', tone: 'accent', arrow: 'none' });
    paint(ref, GROW_IN(0.5));
    assert.equal(ref.rim.attrs.d, ref.base.attrs.d);
    assert.ok(ref.base.attrs.d !== ref.geo.d, '途中まで');
    assert.equal(ref.rim.attrs.opacity, ref.base.attrs.opacity);
  });
});

describe('B4: 旗の形（shape: flag）の計算', () => {
  const F = { x: 100, y: 200, w: 200, h: 100, shape: 'flag' };
  const tip = 100 * 0.35;

  test('とがりの深さは高さ×0.35。字の四角はとがりを除いた四角', () => {
    assert.equal(LIB.flagTip(100), tip);
    assert.deepEqual(plain(LIB.innerRect(F)), { x: 100, y: 200, w: 200 - tip, h: 100 });
  });

  test('右の辺の深さは真ん中 0・上下の端でとがりの深さ。上下の辺はとがりの所だけ深い。左は 0', () => {
    assert.ok(near(LIB.shapeInset(F, 'r', 250), 0));
    assert.ok(near(LIB.shapeInset(F, 'r', 200), tip));
    assert.equal(LIB.shapeInset(F, 't', 200), 0);
    assert.ok(near(LIB.shapeInset(F, 't', 300), 50));
    assert.equal(LIB.shapeInset(F, 'l', 250), 0);
  });

  test('形の中か外か（右上の角は外、とがりの手前は中）', () => {
    assert.equal(LIB.insideShape(F, 295, 205), false);
    assert.equal(LIB.insideShape(F, 295, 250), true);
    assert.equal(LIB.insideShape(F, 150, 210), true);
    assert.equal(LIB.insideShape(F, 99, 250), false);
  });

  test('線は旗の下の辺につながる（真ん中の x で gap 10px 下）', () => {
    const P = { id: 'p', kind: 'box', x: 150, y: 400, w: 100, h: 60 };
    const g = plain(LIB.edgeGeometry({ from: 'p', to: 'f', fromSide: 't', toSide: 'b', arrow: 'none' }, { p: P, f: { id: 'f', kind: 'box', ...F } }));
    assert.deepEqual(g.pts[g.pts.length - 1], { x: 200, y: 310 });
  });
});

// Git のツリーの見分け（第 2 回の Git の比べた結果）: main の段は濃いめの灰 muted（テーマの gray は水色と明るさが同じで、白黒にすると同じ）。
// 管（lane）の光は芯の色（accent の光だと trace のあと main も水色に見える）。分かれる線の横の部分は元の段の色（headTone）
describe('L1・L2 の追加: muted の線・管の光の色・最初の区間の色（headTone）', () => {
  // '#rrggbb' と 'rgb(r,g,b)' を [r, g, b] に
  const C = s => (String(s).startsWith('#') ? [1, 3, 5].map(i => parseInt(String(s).slice(i, i + 2), 16)) : String(s).match(/\d+/g).map(Number));
  const MUTED = plain(LIB.mixColor('ink', 'white', 0.45)).map(v => Math.round(v));
  const HEAD = { weight: 'lane', tone: 'accent', headTone: 'gray', arrow: 'none', fromGap: 0, via: [[400, 350], [500, 350]] };
  const order = ref => ref.g.children;

  test('muted（ink を white に 4.5 割寄せた灰。箱の muted と同じ色）を線の色に書ける。芯・active の線・光の色', () => {
    const ref = build({ weight: 'lane', tone: 'muted', arrow: 'none' });
    paint(ref, {});
    assert.deepEqual(C(ref.base.attrs.stroke), MUTED);
    assert.deepEqual(C(ref.base.attrs.stroke), plain(EP.nodes.paintColor('muted')).map(v => Math.round(v)));
    paint(ref, STAY);
    assert.deepEqual(C(ref.aIn.attrs.stroke), MUTED);
    assert.deepEqual(C(ref.glow.attrs.stroke), MUTED);
  });

  test('管（lane）の光は芯の色（段の色のまま光る）。管でない tone の線の光は今のまま accent', () => {
    ['gray', 'accent', 'ink', 'warn'].forEach(t => {
      const ref = build({ weight: 'lane', tone: t, arrow: 'none' });
      paint(ref, STAY);
      assert.equal(ref.glow.attrs.stroke, LIB.THEME.hex[t], t);
      assert.equal(ref.glow.attrs.opacity, '0.450', t);
    });
    const thin = build({ weight: 'thin', tone: 'warn', arrow: 'none' });
    paint(thin, STAY);
    assert.equal(thin.glow.attrs.stroke, LIB.THEME.hex.accent);
  });

  test('headTone: 最初の区間（始まりから最初の via まで）の芯をその色で重ねる。縁・ほかの区間は今のまま', () => {
    const ref = build(HEAD);
    paint(ref, {});
    assert.ok(ref.head, '最初の区間の線が無い');
    assert.deepEqual([ref.head.base.attrs.stroke, ref.head.base.attrs['stroke-width'], ref.head.base.attrs.opacity], [rgb('gray'), '8', '1.000']);
    assert.equal(ref.head.base.attrs.d, 'M300.0 350.0L400.0 350.0');
    assert.equal(ref.base.attrs.stroke, rgb('accent'));
    assert.equal(ref.base.attrs.d, ref.geo.d, 'ほかの区間（線の全体）は tone の色のまま');
    const o = order(ref);
    assert.ok(o.indexOf(ref.base) < o.indexOf(ref.head.base) && o.indexOf(ref.head.base) < o.indexOf(ref.aOut), '芯 → 最初の区間 → active の線の順');
  });

  test('headTone: active では最初の区間の芯も元の色のまま（伸びは線全体と同じ dashoffset）。光は最初の区間を除く（元の段の線の光と重ねない）', () => {
    const ref = build(HEAD);
    paint(ref, STAY);
    assert.deepEqual([ref.head.act.attrs.stroke, ref.head.act.attrs['stroke-width'], ref.head.act.attrs.opacity], [LIB.THEME.hex.gray, '8', '1.000']);
    assert.equal(ref.head.act.attrs.d, 'M300.0 350.0L400.0 350.0');
    assert.equal(ref.head.act.attrs['stroke-dasharray'], ref.aIn.attrs['stroke-dasharray']);
    assert.equal(ref.glow.attrs.d, LIB.pathD(ref.geo.pts.slice(1)), '光が最初の区間から始まる');
    assert.equal(ref.aIn.attrs.d, ref.geo.d);
    paint(ref, { sa: 'plain', sb: 'active', va: true, pDraw: 0.3 });
    assert.equal(ref.head.act.attrs['stroke-dashoffset'], ref.aIn.attrs['stroke-dashoffset']);
    // 光は最初の区間（100px）のあとから始まるので、同じ時刻に同じ所まで伸びるよう dashoffset を区間の長さだけ足す
    assert.ok(near(Number(ref.glow.attrs['stroke-dashoffset']) - Number(ref.aIn.attrs['stroke-dashoffset']), 100, 0.11));
    const o = order(ref);
    assert.ok(o.indexOf(ref.aIn) < o.indexOf(ref.head.act), 'active の芯の上に最初の区間');
    assert.equal(ref.g.children.filter(c => c.attrs['stroke-width'] === '32').length, 1, '光は 1 本');
    paint(ref, {});
    assert.equal(ref.head.act.attrs.opacity, '0.000');
  });

  test('headTone: 点線の線でも、光は最初の区間のあとから線と一緒に伸びる', () => {
    const ref = build({ ...HEAD, dotted: true }), len = ref.geo.len;
    paint(ref, { sa: 'plain', sb: 'active', va: true, pDraw: 50 / len });
    assert.equal(ref.head.act.attrs.d, 'M300.0 350.0L350.0 350.0');
    assert.equal(ref.glow.attrs.d, 'M400.0 350.0L400.0 350.0', '最初の区間を伸びきるまで光は長さ 0');
    paint(ref, { sa: 'plain', sb: 'active', va: true, pDraw: 150 / len });
    assert.equal(ref.glow.attrs.d, 'M400.0 350.0L450.0 350.0');
  });

  test('headTone: 最初の区間は線と一緒に伸びる（伸びが区間に届くまでは途中まで、越えたら区間の全部）', () => {
    const ref = build(HEAD), len = ref.geo.len;
    paint(ref, GROW_IN(50 / len));
    assert.equal(ref.head.base.attrs.d, 'M300.0 350.0L350.0 350.0');
    paint(ref, GROW_IN(0.8));
    assert.equal(ref.head.base.attrs.d, 'M300.0 350.0L400.0 350.0');
    assert.equal(ref.head.base.attrs.opacity, ref.base.attrs.opacity);
  });

  test('headTone を書かない線には最初の区間の線が無い（要素の数と順は今のまま）', () => {
    const ref = build({ weight: 'lane', tone: 'accent', arrow: 'none', via: [[400, 350]] });
    assert.equal(ref.head, null);
    assert.deepEqual(ref.g.children.map(c => c.tag), ['path', 'path', 'path', 'path', 'path', 'g'], '光・縁・芯・active の縁・active の芯・✕');
  });
});

describe('build の検査（知らない値・組み合わせの誤り）', () => {
  const run = (extra, src) => {
    const sc = META.normalizeScene(scene({
      nodes: [{ id: 'a', kind: 'box', x: 200, y: 300, w: 240, h: 120, label: 'A' }, { id: 'b', kind: 'box', x: 800, y: 300, w: 240, h: 120, label: 'B' }],
      edges: [{ id: 'e', from: 'a', to: 'b', ...(extra.edge || {}) }],
      ...(extra.node ? { nodes: [{ id: 'a', kind: 'box', x: 200, y: 300, w: 240, h: 120, label: 'A', ...extra.node }, { id: 'b', kind: 'box', x: 800, y: 300, w: 240, h: 120, label: 'B' }] } : {}),
    }), SCENE_FILE);
    return validateScene(sc, src || '', META, new Set()).errors;
  };
  const errs = (extra, src) => run(extra, src).filter(m => !/ステップ|場面/.test(m));

  test('線: 書ける値は通る', () => {
    assert.deepEqual(errs({ edge: { tone: 'gray', weight: 'lane', arrow: 'none', label: 'x', labelPos: 'above', font: 'mono' } }), []);
    assert.deepEqual(errs({ edge: { fromSide: 'c', toSide: 'c', arrow: 'none', fromEnd: 'one', toEnd: 'many' } }), []);
    assert.deepEqual(errs({ edge: { curve: 40, fromSide: 't', toSide: 't' } }), []);
    assert.deepEqual(errs({ edge: { via: [[600, 360], [700, 360]], label: 'x', labelPos: 'below', labelSeg: -1 } }), []);
    assert.deepEqual(errs({ edge: { via: [[600, 360]], weight: 'lane', tone: 'muted', headTone: 'gray', arrow: 'none' } }), []);
    assert.deepEqual(errs({ edge: { via: [[600, 360]], tone: 'accent', headTone: 'muted' } }), []);
  });

  test('線: 知らない値はエラー', () => {
    [[{ tone: 'red' }, /tone は gray・accent・ink・warn/], [{ weight: 'bold' }, /weight は thin・lane/], [{ label: 'x', labelPos: 'top' }, /labelPos は above・below・left・right・on/],
      [{ fromEnd: 'zero', arrow: 'none' }, /fromEnd は one・many/], [{ font: 'serif' }, /font は mono/], [{ curve: 'big' }, /curve は数/],
      [{ via: [[600, 360]], tone: 'accent', headTone: 'red' }, /headTone は gray・accent・ink・warn・muted/]]
      .forEach(([edge, re]) => assert.match(errs({ edge }).join('\n'), re, JSON.stringify(edge)));
  });

  test('線: 組み合わせの誤りはエラー（lane と矢印・端の記号と矢印・curve と via・labelSeg の範囲）', () => {
    assert.match(errs({ edge: { weight: 'lane' } }).join('\n'), /weight: 'lane'（管の線）は arrow: 'none'/);
    assert.match(errs({ edge: { toEnd: 'one' } }).join('\n'), /fromEnd・toEnd は arrow: 'none'/);
    assert.match(errs({ edge: { curve: 30, via: [[600, 360]] } }).join('\n'), /curve と via は一緒に使えない/);
    assert.match(errs({ edge: { label: 'x', labelSeg: 1 } }).join('\n'), /labelSeg は区間の番号/);
    assert.match(errs({ edge: { label: 'x', labelSeg: 0.5 } }).join('\n'), /labelSeg は区間の番号/);
    assert.match(errs({ edge: { curve: 30, labelSeg: 0, label: 'x' } }).join('\n'), /labelSeg は curve と一緒に使えない/);
    assert.match(errs({ edge: { tone: 'accent', headTone: 'gray' } }).join('\n'), /headTone は via と一緒に/);
    assert.match(errs({ edge: { via: [[600, 360]], headTone: 'gray' } }).join('\n'), /headTone は tone か weight: 'lane' と一緒に/);
  });

  test('箱: 書ける値は通る（fill: の書き方は、テーマの色の名前なら色の直書きとみなさない）', () => {
    const node = { fill: 'accentTint', tone: 'warn', font: 'mono', tagTone: 'lime', tag: '追加', radius: 24, stack: true };
    assert.deepEqual(errs({ node }, "{ fill: 'accentTint' }"), []);
    assert.deepEqual(errs({ node: { shape: 'circle', ring: 'accent', w: 120, label: undefined } }), []);
    assert.deepEqual(errs({ node: { kind: 'table' } }).filter(m => /kind/.test(m)), []);
    assert.deepEqual(errs({ node: { shape: 'flag' } }).filter(m => /shape/.test(m)), []);
    assert.deepEqual(errs({ node: { aside: { id: 'a.note', text: '根拠' } } }), []);
    assert.deepEqual(errs({ node: { shape: 'circle', fill: 'muted', w: 120, label: undefined } }, "{ fill: 'muted' }"), []);
    assert.deepEqual(errs({ node: { shape: 'circle', ring: 'muted', w: 120, label: undefined } }), []);
  });

  test('箱: 知らない値はエラー', () => {
    [[{ fill: 'red' }, /fill は .*accentTint・grayTint/], [{ tone: 'red' }, /tone は warn・gray・muted/],
      [{ ring: 'accent' }, /ring は shape: 'circle'/], [{ shape: 'circle', ring: 'pink' }, /ring は .*accent/], [{ font: 'serif' }, /font は mono/],
      [{ tagTone: 'red' }, /tagTone は dark・lime・light/], [{ radius: -1 }, /radius は 0 以上の数/], [{ stack: 'yes' }, /stack は true か false/],
      [{ aside: 'x' }, /aside は \{ id, text \}/], [{ aside: { id: 'a b', text: 'x' } }, /aside は \{ id, text \}/]]
      .forEach(([node, re]) => assert.match(errs({ node }).join('\n'), re, JSON.stringify(node)));
    assert.match(errs({}, "{ fill: '#ff0000' }").join('\n'), /fill/);
  });
});

// aside（B7。箱の右に寄せた字）は自分の名前を持ち、行（lines）と同じに set・pop・delay・reveal の only で出し入れする。
// 描くのは nodes.js（行と同じ作りの要素を ref.lines に入れる）。ここは、名前を行として数える仕組みの側（lib.js の subLines を
// states.js・motion.js・engine.js・build.mjs・figures.js が使う）。aside を書かない箱は今の lines のまま
describe('aside の名前（行と同じに出し入れできる）', () => {
  const N = { id: 'a', kind: 'box', x: 200, y: 300, w: 400, h: 140, label: 'A', aside: { id: 'a.note', text: '根拠' } };
  const sc = extra => META.normalizeScene(scene({ nodes: [N], ...extra }), SCENE_FILE);

  test('subLines: 行のあとに aside を行として足す。aside の無い箱は lines そのもの', () => {
    assert.deepEqual(plain(LIB.subLines(N)), [{ id: 'a.note', text: '根拠', aside: true }]);
    const L = [{ id: 'r1', text: 'x' }];
    assert.equal(LIB.subLines({ lines: L }), L);
    assert.deepEqual(plain(LIB.subLines({})), []);
  });

  test('build: set・delay・pop で aside の名前を指せる。ほかの名前と重なるとエラー', () => {
    const ok = sc({ steps: [{ caption: '一です。' }, { caption: '二です。', set: { 'a.note': 'hide' }, delay: { 'a.note': 0.2 } },
      { caption: '三です。', motion: [{ do: 'pop', on: 'a.note' }] }] });
    assert.deepEqual(validateScene(ok, '', META, new Set()).errors, []);
    const dup = META.normalizeScene(scene({ nodes: [N, { id: 'a.note', kind: 'box', x: 800, y: 300, w: 200, h: 100, label: 'B' }] }), SCENE_FILE);
    assert.match(validateScene(dup, '', META, new Set()).errors.join('\n'), /id「a\.note」が重複/);
  });

  test('状態の積み上げ（states.js）と動きの計画（motion.js）が aside を行として持つ。pop で出すなら最初は隠れる', () => {
    const s = sc({ steps: [{ caption: '一です。' }, { caption: '二です。', motion: [{ do: 'pop', on: 'a.note' }] }] });
    const P = META.planMotion(s);
    assert.ok(P.initHidden.has('a.note'), '最初は隠れる');
    const R = EP.states.resolveScene(s, P);
    assert.deepEqual(plain(R.lines).map(l => [l.id, l.parent]), [['a.note', 'a']]);
    assert.equal(R.init.st['a.note'].vis, false);
  });

  test('図の型: aside の名前に図の id が付き、reveal の only・edit で指せる', () => {
    EP.figures.register('aside-test', {
      layout: () => ({ nodes: [{ id: 'x', kind: 'box', x: 200, y: 300, w: 400, h: 140, label: 'X', aside: { id: 'x.note', text: '根拠' } }], edges: [] }),
      reveal: () => [{ items: [{ do: 'pop', on: 'x' }] }, { items: [{ do: 'pop', on: 'x.note' }] }],
    });
    const out = plain(META.expandFigures(scene({
      figures: [{ id: 'f', type: 'aside-test', size: 'fixed', edit: { 'f.x.note': { text: '別の根拠' } } }], // 基準の大きさ（大きくすると aside に size が付く）
      steps: [{ caption: '一です。', motion: [{ do: 'reveal', on: 'f', only: ['x'] }] }, { caption: '二です。', motion: [{ do: 'reveal', on: 'f', only: ['f.x.note'] }] }],
    }), SCENE_FILE));
    assert.deepEqual(out.nodes[0].aside, { id: 'f.x.note', text: '別の根拠' });
    assert.deepEqual(out.steps[0].motion.map(m => m.on), ['f.x']);
    assert.deepEqual(out.steps[1].motion.map(m => m.on), ['f.x.note']);
  });
});
