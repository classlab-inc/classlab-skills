// 型 cycle（循環図）のテスト: 段階を楕円の上に、いちばん上から時計回りに並べ、円周に沿った弧の矢印でつなぐ。真ん中に名前（元の tech の 18 cycle）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear as linesClear, assertPacketClear as packetClear,
  assertTracedEdges, edgeGeometries, PACKET_BOX } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const STEPS = [{ label: '読む', icon: 'doc' }, { label: '考える', icon: 'ai' }, { label: '道具を使う', icon: 'gear' }, { label: '結果を見る', icon: 'eye' }];
const CYCLE = { id: 'c', type: 'cycle', steps: STEPS, center: 'Agent' };
const run = (extra, sceneExtra) => expandOne(META, { ...CYCLE, ...extra }, sceneExtra);
const mid = n => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
const geoOf = out => byId(edgeGeometries(E, out).map(g => ({ id: g.e.id, pts: g.geo.pts })));

describe('cycle: 並べ方', () => {
  test('名前が決まる（1〜n・center、線 1-2・…・n-1）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['c.1', 'c.2', 'c.3', 'c.4', 'c.center']);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['c.1-2', 'c.2-3', 'c.3-4', 'c.4-1']);
    assert.ok(!run({ center: undefined }).nodes.some(n => n.id === 'c.center'), 'center を省いても真ん中の字が出る');
  });

  test('既定の置き場所と、決めた置き場所に収まる（厚みを含む）。線も area の中', () => {
    for (const area of [undefined, [700, 260, 1140, 620], [100, 270, 1300, 600]]) {
      const out = run(area ? { area } : {}), a = area || META.FIGURE_AREA;
      assertInArea(out.nodes, a, DEPTH);
      Object.values(geoOf(out)).forEach(g => g.pts.forEach(p => assert.ok(p.x >= a[0] && p.x <= a[0] + a[2] && p.y >= a[1] && p.y <= a[1] + a[3],
        `線 ${g.id} が area の外（${Math.round(p.x)},${Math.round(p.y)}）`)));
    }
  });

  test('箱どうし・真ん中の字が重ならない（厚みを含めて 24px 以上）。3〜6 個', () => {
    for (let n = 3; n <= 6; n++) {
      const steps = Array.from({ length: n }, (_, i) => ({ label: `段階 ${i + 1}`, icon: 'gear' }));
      assertNoOverlap(run({ steps }).nodes, GAP, DEPTH);
      linesClear(E, run({ steps }));
    }
  });

  test('いちばん上から時計回り（4 個: 上・右・下・左）。真ん中の字は輪の真ん中', () => {
    const n = byId(run({}).nodes), c = mid(n['c.center']);
    const [p1, p2, p3, p4] = [1, 2, 3, 4].map(i => mid(n[`c.${i}`]));
    assert.ok(Math.abs(p1.x - c.x) < 1 && p1.y < c.y, '1 が真上にない');
    assert.ok(p2.x > c.x && Math.abs(p2.y - c.y) < 1, '2 が右にない');
    assert.ok(Math.abs(p3.x - c.x) < 1 && p3.y > c.y, '3 が真下にない');
    assert.ok(p4.x < c.x && Math.abs(p4.y - c.y) < 1, '4 が左にない');
  });

  test('段の間は時計回りの弧の矢印（外へふくらむ curve・矢印あり）。最後は振り出しへ戻る', () => {
    const out = run({}), e = byId(out.edges), n = byId(out.nodes), c = mid(n['c.center']), g = geoOf(out);
    ['c.1-2', 'c.2-3', 'c.3-4', 'c.4-1'].forEach(id => {
      assert.ok(e[id].curve > 0, `${id} の curve が外へふくらまない（${e[id].curve}）`);
      assert.equal(e[id].arrow, undefined);
      const pts = g[id].pts, apex = pts[Math.floor(pts.length / 2)], ends = [pts[0], pts[pts.length - 1]];
      const r = p => Math.hypot(p.x - c.x, p.y - c.y);
      assert.ok(r(apex) > Math.min(...ends.map(r)), `${id} の弧が内へ入る`);
    });
    assert.equal(e['c.4-1'].from, 'c.4');
    assert.equal(e['c.4-1'].to, 'c.1');
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    run({}).nodes.filter(n => n.kind !== 'text').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('線が箱と真ん中の字を横切らない。札（アイコン）が動きの途中で箱に重ならない', () => {
    const out = run({});
    linesClear(E, out);
    packetClear(E, out, out.edges.map(e => e.id), PACKET_BOX.icon);
  });

  test('edit・omit が効く', () => {
    const out = run({ edit: { 'c.2': { sub: '直した' } }, omit: ['c.center'] });
    assert.equal(byId(out.nodes)['c.2'].sub, '直した');
    assert.ok(!out.nodes.some(n => n.id === 'c.center'));
  });
});

describe('cycle: データの間違い', () => {
  test('段階は 3〜6 個', () => {
    assertFigureError(() => run({ steps: STEPS.slice(0, 2) }), [SCENE_FILE, '図 c', 'steps', '3']);
    const seven = Array.from({ length: 7 }, (_, i) => `段階 ${i + 1}`);
    assertFigureError(() => run({ steps: seven }), [SCENE_FILE, '図 c', 'steps は 6 個まで', '7 個']);
  });
  test('段階の字が無い・知らない項目・center が文字でない', () => {
    assertFigureError(() => run({ steps: [{ icon: 'doc' }, 'b', 'c'] }), [SCENE_FILE, '図 c', 'steps[0]', 'label']);
    assertFigureError(() => run({ steps: [{ label: 'a', color: 'x' }, 'b', 'c'] }), [SCENE_FILE, '図 c', 'steps[0]', '知らない項目']);
    assertFigureError(() => run({ center: 5 }), [SCENE_FILE, '図 c', 'center', '文字']);
  });
  test('置き場所に入らない', () => {
    assertFigureError(() => run({ area: [100, 270, 600, 300] }), [SCENE_FILE, '図 c', '置き場所に入らない']);
  });
});

describe('cycle: 決まった動き', () => {
  const stepOf = (m, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 真ん中の字 → 1 → 弧が伸びて 2 → … → 最後の弧（振り出しへ戻る）', () => {
    const s = stepOf({ do: 'reveal', on: 'c', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('c.center'), 0.2);
    assert.ok(at('c.1') > at('c.center'));
    [[1, 2], [2, 3], [3, 4]].forEach(([a, b]) => {
      assert.ok(at(`c.${a}-${b}`) >= at(`c.${a}`), `弧 ${a}-${b} が箱 ${a} より先`);
      assert.ok(at(`c.${b}`) > at(`c.${a}-${b}`), `箱 ${b} が弧より先`);
    });
    assert.ok(at('c.4-1') > at('c.4'));
    assert.equal(s.motion.find(m => m.on === 'c.1-2').do, 'grow');
    assert.equal(s.set['c.1-2'], 'plain');
  });

  test('trace（既定）: 1 から 1 周して 1 に戻る。通った箱は済み、着いた 1 は今ここ', () => {
    const s = stepOf({ do: 'trace', on: 'c' });
    ['c.2', 'c.3', 'c.4'].forEach(id => assert.equal(s.set[id], 'done'));
    assert.equal(s.set['c.1'], 'active');
    assertTracedEdges(s, ['c.1-2', 'c.2-3', 'c.3-4', 'c.4-1']);
    assert.ok(s.delay['c.4-1'] > s.delay['c.1-2']);
  });

  test('trace（from・to）: 2 から 4 まで。ほかの箱と線は触らない', () => {
    const s = stepOf({ do: 'trace', on: 'c', from: 'c.2', to: 'c.4' });
    assert.equal(s.set['c.2'], 'done');
    assert.equal(s.set['c.3'], 'done');
    assert.equal(s.set['c.4'], 'active');
    assertTracedEdges(s, ['c.2-3', 'c.3-4']);
    assert.ok(!('c.1' in s.set) && !('c.4-1' in s.set) && !('c.1-2' in s.set));
    assertFigureError(() => stepOf({ do: 'trace', on: 'c', to: 'c.9' }), [SCENE_FILE, '図 c', 'to']);
  });

  test('trace の text（札の字）は文字。線に収まらない字は止まる', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 'c', text: 5 }), [SCENE_FILE, '図 c', 'trace の text', '文字']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'c', text: 'とても長い札の字を流します' }), [SCENE_FILE, '図 c', '札「とても長い札の字を流します」', '収まらない']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...CYCLE }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'c' }] }, { caption: '二', motion: [{ do: 'trace', on: 'c' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
  });
});
