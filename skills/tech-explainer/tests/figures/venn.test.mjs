// 型 venn（ベン図）のテスト: 2〜3 個の半透明の円を重ね、円の重ならない所に名前、真ん中に濃い丸の札（元の tech の venn）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertFigureError } from '../helpers/figures.mjs';

const { META } = engine();
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const V = { id: 'v', type: 'venn', circles: ['一貫性', '可用性', '分断への強さ'], center: '全部は\n無理' };
const run = (extra, sceneExtra) => expandOne(META, { ...V, ...extra }, sceneExtra);
const free = n => n.overlap === true || n.translucent === true;
const ov = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 2 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 2;
const mid = n => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });

describe('venn: 並べ方', () => {
  test('名前: 円 N（半透明・重なってよい）・名前 N.name・真ん中 center', () => {
    const n = byId(run({}).nodes);
    ['v.1', 'v.2', 'v.3', 'v.1.name', 'v.3.name', 'v.center'].forEach(id => assert.ok(n[id], id));
    ['v.1', 'v.2', 'v.3'].forEach(id => {
      assert.equal(n[id].shape, 'circle');
      assert.equal(n[id].translucent, true);
      assert.equal(n[id].w, n[id].h);
    });
    assert.deepEqual(['v.1', 'v.2', 'v.3'].map(id => n[id].fill), ['muted', 'gray', 'accent']);
    assert.equal(n['v.1.name'].label, '一貫性');
    assert.equal(n['v.center'].shape, 'circle');
    assert.equal(n['v.center'].fill, 'ink');
  });

  test('3 つ: 上に 1 つ、下の左右に 2 つ。円は重なり、真ん中の札は 3 つの円の中心の真ん中', () => {
    const n = byId(run({}).nodes), c = ['v.1', 'v.2', 'v.3'].map(id => mid(n[id]));
    assert.ok(c[0].y < c[1].y && Math.abs(c[1].y - c[2].y) < 1.5 && c[1].x < c[0].x && c[2].x > c[0].x);
    const R = n['v.1'].w / 2, dist = Math.hypot(c[0].x - c[1].x, c[0].y - c[1].y);
    assert.ok(dist < 2 * R * 0.8, '円が十分に重ならない');
    const g = { x: (c[0].x + c[1].x + c[2].x) / 3, y: (c[0].y + c[1].y + c[2].y) / 3 }, m = mid(n['v.center']);
    assert.ok(Math.hypot(g.x - m.x, g.y - m.y) < 2);
  });

  test('名前は自分の円の、ほかの円から遠い側。重ならない（円は外す）。置き場所に収まる', () => {
    const out = run({}), n = byId(out.nodes);
    const c1 = mid(n['v.1']), c2 = mid(n['v.2']), c3 = mid(n['v.3']);
    assert.ok(mid(n['v.1.name']).y < c1.y, '上の円の名前が上にない');
    assert.ok(mid(n['v.2.name']).x < c2.x, '左下の円の名前が左にない');
    assert.ok(mid(n['v.3.name']).x > c3.x, '右下の円の名前が右にない');
    const hard = out.nodes.filter(x => !free(x));
    for (let i = 0; i < hard.length; i++) for (let j = i + 1; j < hard.length; j++) assert.ok(!ov(hard[i], hard[j]), `${hard[i].id} と ${hard[j].id}`);
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
    const area = [900, 260, 940, 610];
    assertInArea(run({ area }).nodes, area, DEPTH);
  });

  test('2 つ: 左右に重ね、真ん中の札は重なりの真ん中。center を省くと札を作らない', () => {
    const n = byId(run({ circles: ['探す', '並べ直す'], center: 'rerank' }).nodes);
    const a = mid(n['v.1']), b = mid(n['v.2']);
    assert.ok(Math.abs(a.y - b.y) < 1.5 && a.x < b.x);
    assert.ok(Math.abs(mid(n['v.center']).x - (a.x + b.x) / 2) < 2);
    assert.ok(!run({ center: undefined }).nodes.some(x => x.id === 'v.center'));
  });
});

describe('venn: データの間違い', () => {
  test('circles は 2〜3 個の文字', () => {
    assertFigureError(() => run({ circles: ['a'] }), [SCENE_FILE, '図 v', 'circles', '2〜3']);
    assertFigureError(() => run({ circles: ['a', 'b', 'c', 'd'] }), ['circles は 3 個まで']);
    assertFigureError(() => run({ circles: ['a', 5] }), ['circles[1]']);
  });
  test('名前・真ん中の字が入らない、置き場所が小さい', () => {
    assertFigureError(() => run({ circles: ['とても長い円の名前が入らない', 'b', 'c'] }), ['circles[0]', '入らない']);
    assertFigureError(() => run({ center: 'とても長い真ん中の札の字' }), ['center', '入らない']);
    assertFigureError(() => run({ area: [100, 270, 300, 200] }), ['置き場所に入らない']);
  });
});

describe('venn: 決まった動き', () => {
  test('reveal: 円が 1 つずつ名前と出る → 真ん中の札が出て波紋', () => {
    const out = run({}, { steps: [{ caption: '重なりです。', motion: [{ do: 'reveal', on: 'v' }] }] });
    const m = out.steps[0].motion, at = (d, on) => (m.find(x => x.do === d && x.on === on) || {}).at;
    assert.ok(at('pop', 'v.1') < at('pop', 'v.2') && at('pop', 'v.2') < at('pop', 'v.3'));
    assert.ok(at('pop', 'v.1.name') >= at('pop', 'v.1'));
    assert.ok(at('pop', 'v.center') > at('pop', 'v.3'));
    assert.ok(at('ripple', 'v.center') >= at('pop', 'v.center'));
  });
  test('reveal の circles: [番号] はその円だけ、part: center は真ん中だけ', () => {
    const steps = [
      { caption: '1 つ目です。', motion: [{ do: 'reveal', on: 'v', circles: [1] }] },
      { caption: '真ん中です。', motion: [{ do: 'reveal', on: 'v', part: 'center' }] },
    ];
    const out = run({}, { steps });
    assert.deepEqual(out.steps[0].motion.map(x => x.on).sort(), ['v.1', 'v.1.name']);
    assert.ok(out.steps[1].motion.every(x => x.on === 'v.center'));
    assertFigureError(() => run({}, { steps: [{ caption: 'x', motion: [{ do: 'reveal', on: 'v', circles: [4] }] }] }), ['circles', '1〜3']);
  });
});
