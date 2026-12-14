// 型 chart（棒グラフ）のテスト: 左のカードに縦の棒（値は棒の上、名前は棒の下、下に細い基準線だけ）、右のカードに要点の大きな数（任意）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const CHART = {
  id: 'c', type: 'chart', title: '上限で止まった回数', unit: '回',
  bars: [{ label: '9 月', value: 12 }, { label: '10 月', value: 7 }, { label: '11 月', value: 2, highlight: true }],
  kpi: { title: '減った割合', value: 83, unit: '％', note: '9 月と 11 月の比較' },
};
const run = (extra, sceneExtra) => expandOne(META, { ...CHART, ...extra }, sceneExtra);
const inside = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

describe('chart: 並べ方', () => {
  test('名前が決まる（card・title・棒 1〜n・n.value・n.label・基準線 base、要点 kpi・kpi.*）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      'c.1', 'c.1.label', 'c.1.value', 'c.2', 'c.2.label', 'c.2.value', 'c.3', 'c.3.label', 'c.3.value',
      'c.base.l', 'c.base.r', 'c.card', 'c.kpi', 'c.kpi.note', 'c.kpi.title', 'c.kpi.unit', 'c.kpi.value', 'c.title',
    ]);
    assert.deepEqual(out.edges.map(e => e.id), ['c.base']);
  });

  test('既定と決めた置き場所に収まり、箱どうしが重ならない。カードの中身はカードに収まる', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 270, 1200, 560];
    const out = run({ area }), n = byId(out.nodes);
    assertInArea(out.nodes, area, DEPTH);
    const frames = out.nodes.filter(x => x.kind === 'frame');
    assertNoOverlap(out.nodes.filter(x => x.kind !== 'frame' && x.kind !== 'text'), GAP, DEPTH);
    ['c.1', 'c.2', 'c.3', 'c.1.value', 'c.3.label', 'c.title'].forEach(id => assert.ok(inside(n[id], n['c.card']), `${id} がカードの外`));
    ['c.kpi.value', 'c.kpi.unit', 'c.kpi.note', 'c.kpi.title'].forEach(id => assert.ok(inside(n[id], n['c.kpi']), `${id} が要点のカードの外`));
    assert.equal(frames.length, 2);
  });

  test('棒は縦。下の端が基準線にそろい、高さは値に比例。値は棒の上、名前は基準線の下', () => {
    const out = run({}), n = byId(out.nodes);
    const bottom = id => n[id].y + n[id].h;
    assert.equal(bottom('c.1'), bottom('c.2'));
    assert.equal(bottom('c.1'), bottom('c.3'));
    assert.ok(Math.abs(n['c.2'].h / n['c.1'].h - 7 / 12) < 0.02);
    const baseY = n['c.base.l'].y + n['c.base.l'].h / 2;
    assert.ok(bottom('c.1') + DEPTH <= baseY, '棒の厚みが基準線にかかる');
    [1, 2, 3].forEach(i => {
      assert.ok(n[`c.${i}.value`].y + n[`c.${i}.value`].h <= n[`c.${i}`].y, `値 ${i} が棒の上にない`);
      assert.ok(n[`c.${i}.label`].y > baseY, `名前 ${i} が基準線の下にない`);
      assert.ok(Math.abs((n[`c.${i}.value`].x + n[`c.${i}.value`].w / 2) - (n[`c.${i}`].x + n[`c.${i}`].w / 2)) < 1);
    });
    assert.ok(n['c.2'].x > n['c.1'].x + n['c.1'].w);
  });

  test('強調の棒（highlight）は accent の塗り、ほかは gray。値の字は {v}＋単位で、count で数えられる', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['c.3'].fill, 'accent');
    assert.equal(n['c.1'].fill, 'gray');
    assert.equal(n['c.1.value'].label, '{v}回');
    assert.equal(n['c.1.value'].value, 12);
    assert.equal(n['c.kpi.value'].value, 83);
    assert.equal(n['c.kpi.unit'].label, '％');
    assert.ok(n['c.kpi.value'].size >= 96, '要点の数は大きい');
    assert.equal(n['c.kpi.note'].tone, 'muted');
  });

  test('基準線は細い線で、棒と札を横切らない。要点が無ければカードは 1 枚で幅いっぱい', () => {
    const out = run({});
    assertLinesClear(E, out, { skip: x => x.kind === 'frame' });
    assert.equal(byId(out.edges)['c.base'].weight, 'thin');
    const one = run({ kpi: undefined }), n = byId(one.nodes);
    assert.ok(!n['c.kpi']);
    assert.equal(n['c.card'].w, META.FIGURE_AREA[2]);
  });

  test('omit が効く（要点の補足を消す）', () => {
    const out = run({ omit: ['c.kpi.note'] });
    assert.ok(!out.nodes.some(x => x.id === 'c.kpi.note'));
  });
});

describe('chart: データの間違い', () => {
  test('bars は 2〜6、value は正の数、label は文字', () => {
    assertFigureError(() => run({ bars: [{ label: 'a', value: 1 }] }), [SCENE_FILE, '図 c', 'bars']);
    const seven = Array.from({ length: 7 }, (_, i) => ({ label: `${i}`, value: 1 }));
    assertFigureError(() => run({ bars: seven }), [SCENE_FILE, '図 c', 'bars は 6 個まで']);
    assertFigureError(() => run({ bars: [{ label: 'a', value: 0 }, { label: 'b', value: 1 }] }), [SCENE_FILE, '図 c', 'bars[0].value', '正の数']);
    assertFigureError(() => run({ bars: [{ label: 'a', value: '3' }, { label: 'b', value: 1 }] }), [SCENE_FILE, '図 c', 'bars[0].value']);
    assertFigureError(() => run({ bars: [{ value: 3 }, { label: 'b', value: 1 }] }), [SCENE_FILE, '図 c', 'bars[0]', 'label']);
  });
  test('kpi には title と value が要る・知らない項目はエラー', () => {
    assertFigureError(() => run({ kpi: { value: 3 } }), [SCENE_FILE, '図 c', 'kpi', 'title']);
    assertFigureError(() => run({ kpi: { title: 'a', value: 3, color: 'x' } }), [SCENE_FILE, '図 c', '知らない項目', 'color']);
  });
  test('置き場所に入らない（字が棒の幅に入らない・高さが足りない）', () => {
    assertFigureError(() => run({ area: [100, 270, 700, 600] }), [SCENE_FILE, '図 c', '置き場所に入らない']);
    assertFigureError(() => run({ area: [100, 270, 1700, 240] }), [SCENE_FILE, '図 c', '置き場所に入らない', '高さ']);
  });
});

describe('chart: 決まった動き', () => {
  const stepOf = (m, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];
  test('reveal: カードと基準線 → 棒が左から順に出て、値が 0 から数える → 強調の棒に波紋 → 要点', () => {
    const s = stepOf({ do: 'reveal', on: 'c', at: 0.2 });
    const at = (id, d) => s.motion.find(m => m.on === id && m.do === (d || 'pop')).at;
    assert.equal(at('c.card'), 0.2);
    assert.equal(s.motion.find(m => m.on === 'c.base').do, 'grow');
    assert.ok(at('c.2') > at('c.1') && at('c.3') > at('c.2'));
    const counts = s.motion.filter(m => m.on === 'c.1.value' && m.do === 'count');
    assert.deepEqual(counts.map(m => m.to), [0, 12], '0 にしてから値まで数える');
    assert.ok(counts[1].at >= at('c.1.value'));
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'c.3'));
    assert.ok(at('c.kpi') > at('c.3'));
    assert.deepEqual(s.motion.filter(m => m.on === 'c.kpi.value' && m.do === 'count').map(m => m.to), [0, 83]);
  });
  test('reveal の only: 書いた箱だけ（要点を後のステップで出せる）', () => {
    const s = stepOf({ do: 'reveal', on: 'c', only: ['c.kpi', 'c.kpi.title', 'c.kpi.value', 'c.kpi.unit', 'c.kpi.note'] });
    assert.ok(!s.motion.some(m => m.on === 'c.1'));
    assert.ok(s.motion.some(m => m.on === 'c.kpi.value' && m.do === 'count'));
  });
  test('normalizeScene のあとの motion は今の部品だけ', () => {
    const raw = { no: 1, title: 'x', figures: [CHART], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'c' }] }] };
    META.normalizeScene(raw, SCENE_FILE).steps[0].motion.forEach(m => assert.ok(['pop', 'grow', 'count', 'ripple'].includes(m.do), m.do));
  });
});
