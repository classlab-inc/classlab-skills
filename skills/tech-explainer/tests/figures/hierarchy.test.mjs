// 型 hierarchy（階層図）のテスト: 根を上（direction: 'right' なら左）、子を次の段へ。葉を等間隔に並べ、親は子の真ん中に寄せる。
// 段は塗りで読めるようにする（元の tech〈slidegen の trial-types 06.png〉: 根は濃紺、1 段目は薄い水色、2 段目から下は白）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertTracedEdges, assertLinesClear as linesClear } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const CHILDREN = [
  { label: 'domain', sub: 'ルールの芯', children: ['Entity'] },
  { label: 'application', sub: 'やること', children: ['UseCase', 'Port'] },
  { label: 'infrastructure', sub: '外とつなぐ', children: ['adapter', 'container'] },
  { label: 'interfaces', sub: '入口', children: ['middleware'] },
];
const HIER = { id: 'h', type: 'hierarchy', root: 'src/lib', children: CHILDREN };
// right は葉を縦に並べるので、sub の無い箱にする（sub つきの 1 段目は、子 1 つの枠〈高さ約 70px〉に入らない）
const RIGHT = { direction: 'right', children: CHILDREN.map(({ sub, ...c }) => c) };
const run = (extra, sceneExtra) => expandOne(META, { ...HIER, ...extra }, sceneExtra);
const LEAVES = ['h.1.1', 'h.2.1', 'h.2.2', 'h.3.1', 'h.3.2', 'h.4.1'];
const cx = n => n.x + n.w / 2;
const cy = n => n.y + n.h / 2;
const short = n => Array.from({ length: n }, (_, i) => `葉${i + 1}`);

// 線が、両端のほかの箱の中（厚みの所も。外形から 1px）を通らない
const assertLinesClear = out => linesClear(E, out, { clear: 1 });

describe('hierarchy: 並べ方', () => {
  test('名前が決まる（根 root・子は道の番号 1・2.1・線 <親>-<子>）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['h.1', 'h.2', 'h.3', 'h.4', 'h.root', ...LEAVES].sort());
    assert.deepEqual(out.edges.map(e => e.id).sort(), [
      'h.1-1.1', 'h.2-2.1', 'h.2-2.2', 'h.3-3.1', 'h.3-3.2', 'h.4-4.1', 'h.root-1', 'h.root-2', 'h.root-3', 'h.root-4',
    ]);
    const e = byId(out.edges)['h.2-2.1'];
    assert.equal(e.from, 'h.2');
    assert.equal(e.to, 'h.2.1');
    assert.equal(byId(out.nodes)['h.2'].sub, 'やること');
  });

  test('既定と決めた置き場所に収まる（down・right、厚みを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 270, 1600, 600];
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertInArea(run(RIGHT).nodes, META.FIGURE_AREA, DEPTH);
  });

  test('箱どうしが重ならない（厚みを含めて 24px 以上。上限いっぱいの数でも）', () => {
    assertNoOverlap(run({}).nodes, GAP, DEPTH);
    assertNoOverlap(run(RIGHT).nodes, GAP, DEPTH);
    const down8 = [{ label: 'A', children: short(4) }, { label: 'B', children: short(3) }, '葉8'];
    assertNoOverlap(run({ children: down8 }).nodes, GAP, DEPTH);
    const right6 = [{ label: 'A', children: [{ label: 'A1', children: ['a', 'b'] }, 'c'] }, { label: 'B', children: ['d', 'e'] }, 'f'];
    assertNoOverlap(run({ children: right6, direction: 'right' }).nodes, GAP, DEPTH);
  });

  test('down: 根が上、段ごとに下へ。同じ段は同じ高さ、葉は等間隔、親は子の真ん中', () => {
    const n = byId(run({}).nodes);
    ['h.1', 'h.2', 'h.3', 'h.4'].forEach(id => {
      assert.ok(n[id].y > n['h.root'].y + n['h.root'].h, `${id} が根より下にない`);
      assert.equal(n[id].y, n['h.1'].y);
    });
    LEAVES.forEach(id => assert.ok(n[id].y > n['h.1'].y + n['h.1'].h));
    const xs = LEAVES.map(id => cx(n[id])), step = xs[1] - xs[0];
    xs.forEach((x, i) => { if (i) assert.ok(Math.abs(x - xs[i - 1] - step) <= 1, '葉が等間隔でない'); assert.ok(i === 0 || x > xs[i - 1]); });
    assert.ok(Math.abs(cx(n['h.2']) - (cx(n['h.2.1']) + cx(n['h.2.2'])) / 2) <= 1, '親が子の真ん中にない');
    assert.ok(Math.abs(cx(n['h.1']) - cx(n['h.1.1'])) <= 1);
    assert.ok(Math.abs(cx(n['h.root']) - (cx(n['h.1']) + cx(n['h.4'])) / 2) <= 1);
  });

  test('right: 根が左、段ごとに右へ。葉は縦に等間隔、親は子の真ん中', () => {
    const n = byId(run(RIGHT).nodes);
    ['h.1', 'h.2', 'h.3', 'h.4'].forEach(id => {
      assert.ok(n[id].x > n['h.root'].x + n['h.root'].w);
      assert.equal(n[id].x, n['h.1'].x);
    });
    const ys = LEAVES.map(id => cy(n[id])), step = ys[1] - ys[0];
    ys.forEach((y, i) => { if (i) assert.ok(Math.abs(y - ys[i - 1] - step) <= 1, '葉が等間隔でない'); });
    assert.ok(Math.abs(cy(n['h.3']) - (cy(n['h.3.1']) + cy(n['h.3.2'])) / 2) <= 1);
  });

  test('葉が浅い段にあっても、葉の 1 つとして並ぶ（親はその子の真ん中）', () => {
    const n = byId(run({ children: ['A', { label: 'B', children: ['b1', 'b2', 'b3'] }] }).nodes);
    assert.ok(n['h.1'].x + n['h.1'].w < n['h.2.1'].x, '浅い葉 A が B の子と横に重なる');
    assert.ok(Math.abs(cx(n['h.2']) - cx(n['h.2.2'])) <= 1);
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    [run({}), run(RIGHT)].forEach(out => out.nodes.forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    }));
  });

  test('英字の多い箱（infrastructure など）は、場所があれば英字の分だけ広く取る（✓ の分を残して字が真ん中に来る。units は英字を狭く見積もる）', () => {
    const latin = s => (String(s || '').match(/[\x21-\x7e]/g) || []).length;
    const want = n => META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits).w + Math.max(latin(n.label) * 0.12 * n.size, latin(n.sub) * 0.12 * 24);
    const down = byId(run({}).nodes)['h.3'];                                             // infrastructure（子 2 つの枠があり、場所が足りる）
    assert.ok(down.w + 1 >= want(down), `「${down.label}」: 幅 ${down.w} / 取りたい ${Math.ceil(want(down))}`);
    run(RIGHT).nodes.forEach(n => assert.ok(n.w + 1 >= want(n), `${n.id}「${n.label}」: 幅 ${n.w} / 取りたい ${Math.ceil(want(n))}`)); // right は段の幅にそろう
  });

  test('線は矢印なしで親の辺から子の辺へ折れて進み、ほかの箱を横切らない', () => {
    const out = run({});
    out.edges.forEach(e => {
      assert.equal(e.arrow, 'none');
      assert.deepEqual([e.fromSide, e.toSide], ['b', 't']);
    });
    assertLinesClear(out);
    const right = run(RIGHT);
    right.edges.forEach(e => assert.deepEqual([e.fromSide, e.toSide], ['r', 'l']));
    assertLinesClear(right);
    assertLinesClear(run({ children: ['A', { label: 'B', children: ['b1', 'b2', 'b3'] }] }));
  });

  test('段と段のあいだは、たどる札（packet）が箱にかからない広さ（厚みを除いて 96px 以上）', () => {
    const n = byId(run({}).nodes);
    assert.ok(n['h.1'].y - (n['h.root'].y + n['h.root'].h + DEPTH) >= 96);
    const r = byId(run(RIGHT).nodes);
    assert.ok(r['h.1'].x - (r['h.root'].x + r['h.root'].w + DEPTH) >= 96);
  });

  test('段ごとの塗り: 根は濃紺（ink）、1 段目は薄い水色（accentTint）、2 段目から下は白（塗りを書かない）。right でも同じ', () => {
    [run({}), run(RIGHT)].forEach(out => {
      const n = byId(out.nodes);
      assert.equal(n['h.root'].fill, 'ink');
      ['h.1', 'h.2', 'h.3', 'h.4'].forEach(id => assert.equal(n[id].fill, 'accentTint', id));
      LEAVES.forEach(id => assert.equal(n[id].fill, undefined, id));
    });
    const deep = byId(run({ children: [{ label: 'A', children: [{ label: 'A1', children: ['a'] }] }] }).nodes);
    assert.equal(deep['h.1.1'].fill, undefined);
    assert.equal(deep['h.1.1.1'].fill, undefined);
  });

  // 元の 06.png は根が 1 段目の箱より広い（slidegen は横幅の 22% 以上）。狭いと根に見えない
  test('down の根は広く高い: 幅は max(380, 1 段目でいちばん広い箱×1.3)、高さは 96px 以上', () => {
    const n = byId(run({}).nodes), r = n['h.root'];
    const w1 = Math.max(...['h.1', 'h.2', 'h.3', 'h.4'].map(id => n[id].w));
    assert.ok(Math.abs(r.w - Math.max(380, Math.round(w1 * 1.3))) <= 1, `根の幅 ${r.w} / 1 段目 ${w1}`);
    assert.ok(r.h >= 96, `根の高さ ${r.h}`);
    assert.ok(Math.abs(cx(r) - (cx(n['h.1']) + cx(n['h.4'])) / 2) <= 1, '根が 1 段目の真ん中にない');
    const small = byId(run({ children: ['a', 'b'] }).nodes)['h.root'];
    assert.ok(Math.abs(small.w - 380) <= 1, `小さい 1 段目でも根は 380px（${small.w}）`);
    assert.ok(byId(run(RIGHT).nodes)['h.root'].h >= 96);
    // 根の下 3 段（4 段）は既定の area の高さに 96px の根では入らないので、根を 80px まで詰めて入れる（深さの上限を狭めない）
    const deep = run({ children: [{ label: 'A', children: [{ label: 'A1', children: ['a'] }] }] });
    const dr = byId(deep.nodes)['h.root'];
    assert.ok(dr.h >= 80 && dr.h < 96, `4 段の根の高さ ${dr.h}`);
    assertInArea(deep.nodes, META.FIGURE_AREA, DEPTH);
  });

  test('down の根が広い分の場所が無いとき（area が狭い）は、area に収まる分まで（字の要る幅より狭くはしない）', () => {
    const area = [100, 270, 900, 600];
    const out = run({ area, children: ['一', '二'] });
    assertInArea(out.nodes, area, DEPTH);
    assertNoOverlap(out.nodes, GAP, DEPTH);
  });

  test('2 段目から下は字を少し細く（weight 600）。根と 1 段目は今の太さ（書かない）', () => {
    const n = byId(run({}).nodes);
    LEAVES.forEach(id => assert.equal(n[id].weight, 600, id));
    ['h.root', 'h.1', 'h.2', 'h.3', 'h.4'].forEach(id => assert.equal(n[id].weight, undefined, id));
  });

  test('edit・omit が効く（子を消すと、その線も消える）', () => {
    const out = run({ edit: { 'h.3': { sub: 'DB・外の API' } }, omit: ['h.3.2'] });
    assert.equal(byId(out.nodes)['h.3'].sub, 'DB・外の API');
    assert.equal(byId(out.nodes)['h.3.2'], undefined);
    assert.ok(!out.edges.some(e => e.id === 'h.3-3.2'));
  });
});

describe('hierarchy: データの間違い', () => {
  test('root・children が無い、子の書き方が違う、知らない項目', () => {
    assertFigureError(() => run({ root: undefined }), [SCENE_FILE, '図 h', 'root']);
    assertFigureError(() => run({ children: [] }), [SCENE_FILE, '図 h', 'children']);
    assertFigureError(() => run({ children: ['A', 3] }), [SCENE_FILE, '図 h', 'children[1]', 'label']);
    assertFigureError(() => run({ children: [{ label: 'A', color: 'x' }] }), [SCENE_FILE, '図 h', 'children[0]', '知らない項目「color」']);
    assertFigureError(() => run({ children: [{ label: 'A', children: [{ sub: 'x' }] }] }), [SCENE_FILE, '図 h', 'children[0].children[0]', 'label']);
  });
  test('root の sub は文字（数などはエラー）', () => {
    assertFigureError(() => run({ root: { label: 'src', sub: 5 } }), [SCENE_FILE, '図 h', 'root', 'sub', '文字']);
  });
  test('direction は down か right', () => {
    assertFigureError(() => run({ direction: 'up' }), [SCENE_FILE, '図 h', 'direction', 'down', 'right']);
  });
  test('深さ（根の下 3 段まで）・子の数（6 個まで）・箱の数（16 個まで）・葉の数（down 8・right 6）', () => {
    const deep = [{ label: 'A', children: [{ label: 'B', children: [{ label: 'C', children: ['D'] }] }] }];
    assertFigureError(() => run({ children: deep }), [SCENE_FILE, '図 h', '3 段まで', 'D']);
    assertFigureError(() => run({ children: short(7) }), [SCENE_FILE, '図 h', 'children は 6 個まで', '7 個']);
    assertFigureError(() => run({ children: [{ label: 'A', children: short(7) }] }), [SCENE_FILE, '図 h', 'children[0].children は 6 個まで']);
    const seventeen = [{ label: 'A', children: [{ label: 'A1', children: short(3) }, { label: 'A2', children: short(3) }] },
      { label: 'B', children: [{ label: 'B1', children: short(3) }, { label: 'B2', children: short(2) }] }];
    assertFigureError(() => run({ children: seventeen }), [SCENE_FILE, '図 h', '箱は根のほかに 16 個まで', '17 個']);
    assertFigureError(() => run({ children: [{ label: 'A', children: short(5) }, { label: 'B', children: short(4) }] }), [SCENE_FILE, '図 h', '葉', '8 個まで', '9 個']);
    assertFigureError(() => run({ direction: 'right', children: [{ label: 'A', children: short(4) }, { label: 'B', children: short(3) }] }), [SCENE_FILE, '図 h', '葉', '6 個まで', '7 個']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 900, 600] }), [SCENE_FILE, '図 h', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 300] }), [SCENE_FILE, '図 h', '置き場所に入らない', '高さ']);
  });
});

describe('hierarchy: 決まった動き', () => {
  const stepOf = (macro, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [macro] }] }).steps[0];
  const atOf = (s, id, kind) => s.motion.find(m => m.on === id && (!kind || m.do === kind)).at;

  test('reveal: 根が出る → 1 段目への線が伸びて子が出る → 2 段目…と段ごとに', () => {
    const s = stepOf({ do: 'reveal', on: 'h', at: 0.3 });
    assert.equal(atOf(s, 'h.root', 'pop'), 0.3);
    const lv1 = ['h.1', 'h.2', 'h.3', 'h.4'];
    lv1.forEach(id => {
      assert.ok(atOf(s, `h.root-${id.slice(2)}`, 'grow') < atOf(s, id, 'pop'), `線が ${id} より先に伸びない`);
      LEAVES.forEach(leaf => assert.ok(atOf(s, leaf, 'pop') > atOf(s, id, 'pop'), `${leaf} が 1 段目の ${id} より先に出る`));
    });
    assert.ok(atOf(s, 'h.2', 'pop') >= atOf(s, 'h.1', 'pop'), '同じ段は左から順');
    assert.equal(s.set['h.root-1'], 'plain');
    assert.equal(s.set['h.2-2.1'], 'plain');
  });

  test('reveal の only: 書いた箱と、その箱へ入る線だけ', () => {
    const s = stepOf({ do: 'reveal', on: 'h', only: ['h.root', 'h.1', 'h.2'] });
    assert.deepEqual(s.motion.map(m => m.on).sort(), ['h.1', 'h.2', 'h.root', 'h.root-1', 'h.root-2']);
  });

  test('trace（to: h.3.1）: 根は波紋だけ（濃紺の塗りに ✓ を付けない）。通った箱は済み、行き先は今ここ、線の上を札が進む', () => {
    const s = stepOf({ do: 'trace', on: 'h', to: 'h.3.1' });
    assert.equal(s.set['h.root'], undefined, '根に状態（done の ✓）が入る');
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'h.root'));
    assert.equal(s.set['h.3'], 'done');
    assert.equal(s.set['h.3.1'], 'active');
    assertTracedEdges(s, ['h.root-3', 'h.3-3.1']);
    assert.deepEqual(Object.keys(s.set).sort(), ['h.3', 'h.3-3.1', 'h.3.1', 'h.root-3']);
    assert.deepEqual(s.motion.filter(m => m.do === 'packet').map(m => m.on), ['h.root-3', 'h.3-3.1']);
    const rippleRoot = s.motion.find(m => m.do === 'ripple' && m.on === 'h.root').at;
    assert.ok(s.delay['h.3.1'] > s.delay['h.3'] && s.delay['h.3'] > rippleRoot);
    assert.equal(s.motion.find(m => m.do === 'packet').icon, 'arrow');
  });

  test('trace（to なし）: 根から全部の葉へ。葉は今ここ、途中は済み。text で札の字', () => {
    const s = stepOf({ do: 'trace', on: 'h', text: '依存' });
    LEAVES.forEach(id => assert.equal(s.set[id], 'active'));
    ['h.1', 'h.2', 'h.3', 'h.4'].forEach(id => assert.equal(s.set[id], 'done'));
    assert.equal(s.set['h.root'], undefined);
    assert.equal(s.motion.find(m => m.do === 'packet').text, '依存');
    assertTracedEdges(s, ['h.root-1', 'h.1-1.1', 'h.root-2', 'h.2-2.1', 'h.2-2.2', 'h.root-3', 'h.3-3.1', 'h.3-3.2', 'h.root-4', 'h.4-4.1']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'h', to: 'h.9' }), [SCENE_FILE, '図 h', 'to', '箱の名前']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'h', to: 'h.root' }), [SCENE_FILE, '図 h', 'to']);
  });

  test('trace の札の字（text）が線に収まらないと止まる（動きの 1/3・2/3 で札が端の箱に重なるため）。アイコンだけなら通る', () => {
    const small = { root: 'src', direction: 'right', children: [{ label: 'app', children: ['a', 'b'] }, { label: 'lib', children: ['c', 'd'] }] };
    assertFigureError(() => stepOf({ do: 'trace', on: 'h', text: 'たどる' }, small), [SCENE_FILE, '図 h', '札「たどる」', '収まらない']);
    stepOf({ do: 'trace', on: 'h' }, small);
    stepOf({ do: 'trace', on: 'h', text: 'たどる' }, { ...small, direction: 'down' });
    // 段のあいだが上限（160px＋厚み）で止まるときは、area を広げても線は伸びないので、その直し方は出さない
    const err = assertFigureError(() => stepOf({ do: 'trace', on: 'h', text: '問い' }, { root: '根', direction: 'right', children: ['一'] }), [SCENE_FILE, '図 h', '札「問い」', '収まらない', 'アイコンだけ']);
    assert.ok(!err.message.includes('area を広げる'), err.message);
  });

  test('trace の text（札の字）は文字（数などはエラー）', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 'h', text: 5 }), [SCENE_FILE, '図 h', 'trace の text', '文字']);
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...HIER }], steps: [
      { caption: '一', motion: [{ do: 'reveal', on: 'h' }] },
      { caption: '二', motion: [{ do: 'trace', on: 'h', to: 'h.3.1' }] },
    ] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 5 && sc.dur < 25, `場面 ${sc.dur} 秒`);
  });
});
