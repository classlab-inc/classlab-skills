// 字の大きさの部品のテスト（図の大きさ size で、仕組みが書く項目。どれも書いたときだけ効く）:
//   線の札の labelSize（字の大きさ。高さと、横の札の線からの離れも同じ比で）・trace の札（packet）の size・枠の札の tagSize・右の字の aside.size。
// あわせて、線の横の札（labelPos）の基準を 24px に（スキルの決まり「字は 24px 以上」）、Git のツリーの点の光を塗りの色に。
// 書かない線・札・箱は今と同じ要素・同じ見た目（RAG の動画は変わらない）であることも見る。描き方は小さな偽の DOM で確かめる
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { engine, plain, scene, SCENE_FILE } from '../helpers/engine.mjs';
import { edgeGeometries } from '../helpers/figures.mjs';
import { validateScene } from '../../scripts/build.mjs';
import { SKILL } from '../../scripts/lib/engine-files.mjs';

const E = engine();
const { META, EP, ctx } = E;
const LIB = EP.lib, ED = EP.edges, ND = EP.nodes, SH = EP.shapes;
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
const build = e => ED.buildEdge({ id: 'e', from: 'a', to: 'b', ...e }, { a: A, b: B });
const css = readFileSync(join(SKILL, 'engine', 'engine.css'), 'utf8');
const ruleOf = sel => { const m = new RegExp(`(?:^|\\n)${sel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`).exec(css); return m ? m[1] : ''; };
const px = (rule, prop) => { const m = new RegExp(`(?:^|[;\\s])${prop}:\\s*([\\d.]+)px`).exec(rule); return m ? Number(m[1]) : NaN; };

describe('線の横の札（labelPos）の基準は 24px', () => {
  test('lib の SIDE_LABEL と engine.css の .elabel.side（字 24px・高さ 32px・縁取り 8px・線から 26px）', () => {
    assert.deepEqual(plain(LIB.SIDE_LABEL), { size: 24, pad: 8, h: 32, off: 26 });
    const side = ruleOf('.elabel.side');
    assert.equal(px(side, 'font-size'), 24);
    assert.equal(px(side, 'height'), 32);
  });

  test('線に乗る丸札（on）は今のまま 21px（RAG の動画の札）', () => {
    assert.deepEqual(plain(LIB.ON_LABEL), { size: 21, pad: 32, h: 38 });
    const on = ruleOf('.elabel');
    assert.deepEqual([px(on, 'font-size'), px(on, 'height')], [21, 38]);
  });
});

describe('線の札の大きさ labelSize', () => {
  test('labelDims: 書かない札は基準の大きさ。書いた札は、高さと横の札の線からの離れ（packet の高さの半分＋4）も同じ比で大きい', () => {
    assert.deepEqual(plain(LIB.labelDims({ label: 'x', labelPos: 'above' })), { size: 24, pad: 8, h: 32, off: 26 });
    assert.deepEqual(plain(LIB.labelDims({ label: 'x', labelPos: 'above', labelSize: 36 })), { size: 36, pad: 8, h: 48, off: 37 });
    assert.deepEqual(plain(LIB.labelDims({ label: 'x' })), { size: 21, pad: 32, h: 38, off: 0 });
    assert.deepEqual(plain(LIB.labelDims({ label: 'x', labelSize: 42 })), { size: 42, pad: 32, h: 76, off: 0 });
  });

  test('横の札は、大きい札の分だけ線から離れて置かれる（labelBox）', () => {
    const e = { from: 'a', to: 'b', label: '読む', labelPos: 'above', labelSize: 36 };
    const geo = LIB.edgeGeometry(e, { a: A, b: B }), d = LIB.labelDims(e);
    const r = LIB.labelBox(geo, e, { w: 80, h: d.h });
    assert.equal(r.y + r.h, 350 - 37);
  });

  test('描き方: labelSize を書いた札は字の大きさと高さを持つ（丸札は角の丸みも）。書かない札は style に書かない', () => {
    const side = build({ label: '読む', labelPos: 'above', labelSize: 36 }).lab.style;
    assert.deepEqual([side.fontSize, side.height], ['36px', '48px']);
    const on = build({ label: '読む', labelSize: 42 }).lab.style;
    assert.deepEqual([on.fontSize, on.height, on.borderRadius], ['42px', '76px', '38px']);
    const none = build({ label: '読む' }).lab.style;
    assert.deepEqual([none.fontSize, none.height, none.borderRadius], [undefined, undefined, undefined]);
  });

  test('テストの道具（edgeGeometries）も labelSize の札の大きさで見積もる', () => {
    const out = { nodes: [A, B], edges: [{ id: 'e', from: 'a', to: 'b', label: '読む', labelPos: 'below', labelSize: 36 }] };
    const [g] = edgeGeometries(E, out);
    assert.equal(g.label.h, 48);
    assert.equal(g.label.w, META.textUnits('読む') * 36 + 8);
    assert.equal(g.label.y, 350 + 37);
  });
});

describe('trace の札（packet）の size', () => {
  test('packetDims: 書かない札は engine.css の .pkt（字 24・高さ 44・左右 36・アイコンの分 32）。size を書くと同じ比で', () => {
    assert.deepEqual(plain(LIB.packetDims()), { size: 24, h: 44, pad: 36, iconW: 32 });
    assert.deepEqual(plain(LIB.packetDims(36)), { size: 36, h: 66, pad: 36, iconW: 44 });
    const pkt = ruleOf('.pkt');
    assert.deepEqual([px(pkt, 'font-size'), px(pkt, 'height')], [24, 44]);
  });

  test('描き方: size を書いた札は字の大きさ・高さ（アイコンだけなら幅も）を持つ。書かない札は style に書かない', () => {
    const steps = ms => [{ motion: ms.map((m, i) => ({ at: 0, dur: 1, ease: 'inOut', index: i, ...m })) }];
    const top = fakeNode('div'), svg = fakeNode('svg');
    const fx = SH.buildFx({ steps: steps([{ do: 'packet', on: 'e', text: '読む', size: 36 }, { do: 'packet', on: 'e', icon: 'arrow', size: 36 }, { do: 'packet', on: 'e', text: '読む' }]) }, svg, top);
    const [t, ic, plainPk] = ['0-0', '0-1', '0-2'].map(k => fx[k].el.style);
    assert.deepEqual([t.fontSize, t.height, t.width], ['36px', '66px', undefined]);
    assert.deepEqual([ic.fontSize, ic.height, ic.width], ['36px', '66px', '66px']);
    assert.deepEqual([plainPk.fontSize, plainPk.height], [undefined, undefined]);
  });
});

describe('枠の札の tagSize と右の字の aside.size', () => {
  test('tagStyle: tagSize を書いた箱の札は、字の大きさ・高さ・上への出っ張り・角の丸みが同じ比（engine.css の .tag は 24px・高さ 46・上に 23）', () => {
    assert.equal(ND.tagStyle({ tag: '札' }), null);
    // 上への出っ張りも整数の px（高さが奇数のとき半分の px にしない。切り捨てなので figsize.js の外形の見積もり 23×比を超えない）
    assert.deepEqual(plain(ND.tagStyle({ tag: '札', tagSize: 36 })), { fontSize: '36px', height: '69px', top: '-34px', borderRadius: '34.5px' });
    const tag = ruleOf('.nd .tag');
    assert.deepEqual([px(tag, 'font-size'), px(tag, 'height')], [24, 46]);
  });

  test('右の字の見積もり: aside.size を書くとその大きさの字で（書かなければ 24px）', () => {
    const n = { id: 'n', kind: 'box', x: 100, y: 300, w: 400, h: 120, label: 'A', layout: 'row' };
    const need = a => META.contentNeed({ ...n, aside: a }, [{ text: 'A' }], false, META.MARGIN, META.textUnits).w;
    assert.equal(need({ id: 'n.a', text: '右の字', size: 36 }) - need({ id: 'n.a', text: '右の字' }), META.textUnits('右の字') * 12);
  });
});

describe('書ける項目と build の検査', () => {
  test('線の labelSize・箱の tagSize・表の padScale・packet の size は書ける項目', () => {
    assert.ok(META.KEYS.edge.includes('labelSize'));
    assert.ok(META.KEYS.node.includes('tagSize'));
    assert.ok(META.KEYS.node.includes('padScale'));
    assert.ok(META.MOTION_KEYS.packet.includes('size'));
  });
  // 表の区切りの線は、行のあいだの真ん中（engine.css の既定は行のあいだ 12px・上へ 7px・左右 12px）。padScale の表は nodes.js が
  // CSS の変数で入れ直すので、書かない表は今のまま（変数の既定が今の値）
  test('表の区切りの線の場所は CSS の変数（既定は今の値 -7px・12px）', () => {
    const m = /\n\.nd\.k-table \.ln \+ \.ln::before\s*\{([^}]*)\}/.exec(css), sep = m ? m[1] : ''; // ruleOf は「+」を読めない
    assert.match(sep, /top:\s*var\(--sep-top,\s*-7px\)/);
    assert.match(sep, /left:\s*var\(--sep-x,\s*12px\)/);
    assert.match(sep, /right:\s*var\(--sep-x,\s*12px\)/);
  });

  const errs = extra => {
    const sc = META.normalizeScene(scene({
      nodes: [{ id: 'a', kind: 'box', x: 200, y: 300, w: 300, h: 140, label: 'A', ...(extra.node || {}) }, { id: 'b', kind: 'box', x: 900, y: 300, w: 300, h: 140, label: 'B' }],
      edges: [{ id: 'e', from: 'a', to: 'b', ...(extra.edge || {}) }],
      steps: [{ caption: '字幕です。', motion: extra.motion || [] }],
    }), SCENE_FILE);
    return validateScene(sc, '', META, new Set()).errors;
  };
  test('書ける値は通る', () => {
    assert.deepEqual(errs({ edge: { label: '読む', labelSize: 30 }, node: { tag: '札', tagSize: 30, aside: { id: 'a.n', text: '右', size: 30 } },
      motion: [{ do: 'packet', on: 'e', icon: 'arrow', size: 30 }] }), []);
    assert.deepEqual(errs({ node: { kind: 'table', h: 200, lines: [{ id: 'a.1', text: 'id' }], padScale: 1.5 } }), []);
  });
  test('正の数でない大きさはエラー', () => {
    assert.match(errs({ edge: { label: '読む', labelSize: '30' } }).join('\n'), /labelSize は正の数/);
    assert.match(errs({ node: { tag: '札', tagSize: 0 } }).join('\n'), /tagSize は正の数/);
    assert.match(errs({ node: { kind: 'table', lines: [{ id: 'a.1', text: 'id' }], padScale: 0 } }).join('\n'), /padScale は正の数/);
    assert.match(errs({ node: { padScale: 1.5 } }).join('\n'), /padScale は kind: 'table'/);
    assert.match(errs({ node: { aside: { id: 'a.n', text: '右', size: -1 } } }).join('\n'), /aside/);
    assert.match(errs({ motion: [{ do: 'packet', on: 'e', icon: 'arrow', size: 'big' }] }).join('\n'), /size は正の数/);
  });
});

describe('Git のツリーの点の光は塗りの色', () => {
  test('字の無い丸い点（fill か ring を書いた丸）は、active の光が塗りの色（段の色）', () => {
    const dot = extra => ({ id: 'd', kind: 'box', shape: 'circle', x: 0, y: 0, w: 48, h: 48, ...extra });
    assert.equal(ND.glowColor(dot({ fill: 'muted' })), 'muted');
    assert.equal(ND.glowColor(dot({ fill: 'warn' })), 'warn');
    assert.equal(ND.glowColor(dot({ ring: 'ink' })), 'ink');
  });
  test('ほかの箱は今のまま accent（字のある丸・輪郭の色を書いた点・塗りの無い丸・四角）', () => {
    assert.equal(ND.glowColor({ kind: 'box', shape: 'circle', fill: 'accentTint', label: '処理' }), 'accent');
    assert.equal(ND.glowColor({ kind: 'box', shape: 'circle', fill: 'gray', tone: 'gray' }), 'accent');
    assert.equal(ND.glowColor({ kind: 'box', shape: 'circle' }), 'accent');
    assert.equal(ND.glowColor({ kind: 'box', fill: 'ink' }), 'accent');
    assert.equal(ND.glowColor({ kind: 'box' }), 'accent');
  });
});
