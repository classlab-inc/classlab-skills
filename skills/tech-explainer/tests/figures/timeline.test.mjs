// 型 timeline（年表とロードマップ）のテスト。既定は年表（横の軸に点、点の上に日付、下に出来事の箱）、
// variant: 'roadmap' は元の tech の ROADMAP（左下から右上へ上がる丸の段階・矢印・下の札・現在地の札）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertFigureError, assertLinesClear } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const EVENTS = [
  { date: '2020', title: 'RAG', note: '近さで探す' },
  { date: '2023', title: 'rerank', note: '並べ直す' },
  { date: '2024', title: 'GraphRAG', note: 'つながりをたどる' },
  { date: '2025', title: 'Agent RAG', note: '考えて探し直す' },
];
const T = { id: 'y', type: 'timeline', events: EVENTS, current: 3 };
const run = (extra, sceneExtra) => expandOne(META, { ...T, ...extra }, sceneExtra);
const free = n => n.overlap === true || n.translucent === true;
const ov = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
function assertNoOverlapHard(nodes) {
  const xs = nodes.filter(n => !free(n));
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) assert.ok(!ov(xs[i], xs[j]), `${xs[i].id} と ${xs[j].id} が重なる`);
}

describe('timeline: 年表（既定）', () => {
  test('名前: 軸 axis（重なってよい）・点 N.dot・日付 N.date・出来事の箱 N', () => {
    const n = byId(run({}).nodes);
    ['y.axis', 'y.1.dot', 'y.1.date', 'y.1', 'y.4', 'y.4.date'].forEach(id => assert.ok(n[id], id));
    assert.equal(n['y.axis'].kind, 'span');
    assert.equal(n['y.axis'].overlap, true);
    assert.equal(n['y.1.dot'].shape, 'circle');
    assert.equal(n['y.1'].label, 'RAG');
    assert.equal(n['y.1'].sub, '近さで探す');
  });
  test('置き場所に収まり、重ならない。点は等間隔で左から時間の順、日付は点の上、箱は点の下', () => {
    const out = run({});
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlapHard(out.nodes);
    const n = byId(out.nodes), cx = id => n[id].x + n[id].w / 2;
    assert.ok(Math.abs((cx('y.2.dot') - cx('y.1.dot')) - (cx('y.4.dot') - cx('y.3.dot'))) < 1.5);
    assert.ok(n['y.1.date'].y + n['y.1.date'].h <= n['y.1.dot'].y);
    assert.ok(n['y.1'].y >= n['y.1.dot'].y + n['y.1.dot'].h);
    assert.ok(Math.abs(cx('y.2') - cx('y.2.dot')) < 1.5);
    const area = [100, 300, 1200, 520];
    assertInArea(run({ area }).nodes, area, DEPTH);
  });
});

describe('timeline: ロードマップ（variant: roadmap）', () => {
  test('丸の段階が左下から右上へ上がり、後ろほど濃い。丸どうしは矢印、下に札、現在地の札', () => {
    const out = run({ variant: 'roadmap' }), n = byId(out.nodes);
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlapHard(out.nodes);
    for (let i = 2; i <= 4; i++) {
      assert.ok(n[`y.${i}`].x > n[`y.${i - 1}`].x, '左から右へでない');
      assert.ok(n[`y.${i}`].y < n[`y.${i - 1}`].y, '上がっていない');
    }
    assert.equal(n['y.1'].shape, 'circle');
    assert.equal(n['y.1'].w, n['y.1'].h);
    assert.equal(n['y.1'].fill, 'accentTint');
    assert.equal(n['y.4'].fill, 'ink');
    assert.equal(n['y.1.note'].label, '近さで探す');
    assert.equal(n['y.1.note'].y, n['y.4.note'].y, '札の高さがそろわない');
    assert.ok(n['y.now'], '現在地の札が無い');
    assert.equal(n['y.now'].label, '現在地');
    assert.ok(n['y.now'].y + n['y.now'].h <= n['y.3'].y, '現在地の札が丸の上にない');
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['y.1-2', 'y.2-3', 'y.3-4']);
    assertLinesClear(E, out);
  });
  test('丸の中の字が入らないとエラー', () => {
    assertFigureError(() => run({ variant: 'roadmap', events: [{ title: 'とても長い段階の名前です' }, { title: 'B' }, { title: 'C' }, { title: 'D' }, { title: 'E' }, { title: 'F' }] }), [SCENE_FILE, '図 y', '丸', '入らない']);
  });
  // 図の大きさ auto は、area を縮めた置き場所で並べ直して大きくする。ロードマップは低い置き場所では上がり幅を減らすので、
  // 型の keep（上がり幅 ÷ 直径）で、段差がつぶれる倍率を選ばせない（見本 21 で 1 段 53px が 13px になり、ほぼ平らになった）
  test('auto で大きくしても、右上がりの段差（上がり幅 ÷ 直径）を基準より下げない（型の keep）', () => {
    const events = [{ date: '2020', title: 'RAG', note: '近さで探して渡す' }, { date: '2023', title: 'rerank', note: '並べ直す' },
      { date: '2024', title: 'Graph\nRAG', note: 'つながりをたどる' }, { date: '2025', title: 'Agent\nRAG', note: '考えて探し直す' }];
    const rise = out => { const n = byId(out.nodes); return Math.min(...[1, 2, 3].map(i => (n[`y.${i}`].y - n[`y.${i + 1}`].y) / n[`y.${i}`].w)); };
    const fig = { variant: 'roadmap', current: 2, events };
    const base = run({ ...fig, size: 'fixed' }), auto = run({ ...fig, size: 'auto' });
    assert.ok(rise(auto) >= rise(base) - 0.01, `段差 ${rise(auto).toFixed(3)}（基準 ${rise(base).toFixed(3)}）`);
  });
});

describe('timeline: データの間違い', () => {
  test('events は 2〜6 個、title は文字', () => {
    assertFigureError(() => run({ events: [EVENTS[0]] }), [SCENE_FILE, '図 y', 'events', '2〜6']);
    assertFigureError(() => run({ events: Array.from({ length: 7 }, (_, i) => ({ title: `e${i}` })) }), ['events は 6 個まで']);
    assertFigureError(() => run({ events: [{ date: '2020' }, { title: 'b' }] }), ['events[0]', 'title']);
    assertFigureError(() => run({ events: [{ title: 'a', when: 1 }, { title: 'b' }] }), ['知らない項目「when」']);
  });
  test('current は 1〜events の数、variant は roadmap だけ', () => {
    assertFigureError(() => run({ current: 5 }), ['current', '1〜4']);
    assertFigureError(() => run({ variant: 'pie' }), ['variant']);
  });
  test('置き場所に入らない（幅）', () => {
    assertFigureError(() => run({ area: [100, 300, 500, 520], events: EVENTS.concat(EVENTS.slice(0, 2)) }), ['置き場所に入らない', '幅']);
  });
});

describe('timeline: 決まった動き', () => {
  test('年表の reveal: 軸が伸びる → 時間の順に点・日付・箱 → 現在地に波紋して active', () => {
    const out = run({}, { steps: [{ caption: '年表です。', motion: [{ do: 'reveal', on: 'y' }] }] });
    const s = out.steps[0], m = s.motion, at = (d, on) => (m.find(x => x.do === d && x.on === on) || {}).at;
    assert.ok(at('grow', 'y.axis') < at('pop', 'y.1.dot'));
    assert.ok(at('pop', 'y.1.dot') < at('pop', 'y.2.dot') && at('pop', 'y.2.dot') < at('pop', 'y.4.dot'));
    assert.ok(at('pop', 'y.1') >= at('pop', 'y.1.dot'));
    assert.ok(at('ripple', 'y.3.dot') > at('pop', 'y.4'));
    assert.equal(s.set['y.3'], 'active');
  });
  test('ロードマップの reveal: 丸と札 → 矢印が伸びて次の丸 → 現在地の札と波紋', () => {
    const out = run({ variant: 'roadmap' }, { steps: [{ caption: '道のりです。', motion: [{ do: 'reveal', on: 'y' }] }] });
    const s = out.steps[0], m = s.motion, at = (d, on) => (m.find(x => x.do === d && x.on === on) || {}).at;
    assert.ok(at('pop', 'y.1') < at('grow', 'y.1-2') && at('grow', 'y.1-2') < at('pop', 'y.2'));
    assert.ok(at('pop', 'y.now') > at('pop', 'y.4'));
    assert.equal(s.set['y.3'], 'active');
  });
  test('reveal の events: [番号] はその出来事だけ、part: frame は軸だけ', () => {
    const steps = [
      { caption: '軸です。', motion: [{ do: 'reveal', on: 'y', part: 'frame' }] },
      { caption: '2 つです。', motion: [{ do: 'reveal', on: 'y', events: [1, 2] }] },
    ];
    const out = run({}, { steps });
    const on0 = out.steps[0].motion.map(x => x.on), on1 = out.steps[1].motion.map(x => x.on);
    assert.deepEqual(on0, ['y.axis']);
    assert.ok(on1.includes('y.2.date') && !on1.includes('y.3') && !on1.includes('y.axis'));
    assertFigureError(() => run({}, { steps: [{ caption: 'x', motion: [{ do: 'reveal', on: 'y', events: [8] }] }] }), ['events', '1〜4']);
  });
});
