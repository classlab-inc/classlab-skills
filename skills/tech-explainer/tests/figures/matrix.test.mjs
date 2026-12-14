// 型 matrix（2×2 のマトリクス）のテスト: 十字の軸（両端に矢印）と 4 つの区画、軸の両端に名前、項目は区画の中に「点＋名前」。
// 元の tech（ギャラリー 21）: 右上の区画だけ淡い強調の色、ほかは淡い灰。highlight の項目は強調の色の大きな丸（名前は丸の中）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, gapOf } from '../helpers/figures.mjs';

const { META } = engine();
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const INSET = META.MARGIN.inset;
const ITEMS = [
  { label: 'rerank', quadrant: 'tr', highlight: true },
  { label: 'キーワード検索', quadrant: 'bl' },
  { label: 'ベクトル検索', quadrant: 'br' },
  { label: 'Agent RAG', quadrant: 'tl' },
  { label: '全部を渡す', quadrant: 'br' },
];
const MX = {
  id: 'm', type: 'matrix', items: ITEMS,
  xAxis: { low: '遅い', high: '速い' }, yAxis: { low: '粗い', high: '正確' },
};
const run = (extra, sceneExtra) => expandOne(META, { ...MX, ...extra }, sceneExtra);
const QS = ['tl', 'tr', 'bl', 'br'];
const boxes = out => out.nodes.filter(n => n.kind !== 'arrow');
const inside = (c, b) => b.x >= c.x && b.y >= c.y && b.x + b.w <= c.x + c.w && b.y + b.h <= c.y + c.h;

describe('matrix: 並べ方', () => {
  test('名前が決まる（区画 q.tl〜q.br・軸 axis.l/r/t/b・軸の名前 x.low など・項目 1〜n と点 n.dot）', () => {
    const ids = run({}).nodes.map(n => n.id).sort();
    assert.deepEqual(ids, ['m.1', 'm.2', 'm.2.dot', 'm.3', 'm.3.dot', 'm.4', 'm.4.dot', 'm.5', 'm.5.dot',
      'm.axis.b', 'm.axis.l', 'm.axis.r', 'm.axis.t', 'm.q.bl', 'm.q.br', 'm.q.tl', 'm.q.tr', 'm.x.high', 'm.x.low', 'm.y.high', 'm.y.low']);
  });

  test('既定と決めた置き場所に収まる／区画どうし・区画の外の字は重ならない', () => {
    assertInArea(boxes(run({})), META.FIGURE_AREA, DEPTH);
    const area = [700, 270, 1100, 600];
    assertInArea(boxes(run({ area })), area, DEPTH);
    const n = byId(run({}).nodes);
    assertNoOverlap(QS.map(q => n[`m.q.${q}`]).concat(['x.low', 'x.high', 'y.low', 'y.high'].map(k => n[`m.${k}`])), GAP, DEPTH);
  });

  test('区画: 右上は淡い強調の色、ほかは淡い灰。左上・右上が上、左上・左下が左', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['m.q.tr'].fill, 'accentTint');
    ['tl', 'bl', 'br'].forEach(q => assert.equal(n[`m.q.${q}`].fill, 'grayTint'));
    QS.forEach(q => assert.equal(n[`m.q.${q}`].kind, 'frame'));
    assert.ok(n['m.q.tr'].x > n['m.q.tl'].x && n['m.q.bl'].y > n['m.q.tl'].y);
    assert.equal(n['m.q.tl'].y, n['m.q.tr'].y);
  });

  test('軸: 区画のあいだの真ん中から 4 方向へ矢印。端は区画の外へ出る', () => {
    const n = byId(run({}).nodes), tl = n['m.q.tl'], br = n['m.q.br'];
    const c = [(tl.x + tl.w + n['m.q.tr'].x) / 2, (tl.y + tl.h + n['m.q.bl'].y) / 2];
    ['l', 'r', 't', 'b'].forEach(k => {
      const a = n[`m.axis.${k}`];
      assert.equal(a.kind, 'arrow');
      assert.deepEqual(a.from, c);
    });
    assert.ok(n['m.axis.r'].to[0] > br.x + br.w && n['m.axis.l'].to[0] < tl.x);
    assert.ok(n['m.axis.t'].to[1] < tl.y && n['m.axis.b'].to[1] > br.y + br.h);
  });

  test('軸の名前: 縦の軸の上下、横の軸の左右（矢印の先の外）', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['m.y.high'].label, '正確');
    assert.ok(n['m.y.high'].y + n['m.y.high'].h <= n['m.axis.t'].to[1]);
    assert.ok(n['m.y.low'].y >= n['m.axis.b'].to[1]);
    assert.ok(n['m.x.low'].x + n['m.x.low'].w <= n['m.axis.l'].to[0]);
    assert.ok(n['m.x.high'].x >= n['m.axis.r'].to[0]);
  });

  test('項目は自分の区画の中（枠の内側の線から 16px 以上）。点と名前は重ならない', () => {
    const out = run({}), n = byId(out.nodes);
    ITEMS.forEach((it, i) => {
      const q = n[`m.q.${it.quadrant}`];
      const parts = [n[`m.${i + 1}`]].concat(it.highlight ? [] : [n[`m.${i + 1}.dot`]]);
      parts.forEach(p => {
        const inner = { x: q.x + INSET, y: q.y + INSET, w: q.w - INSET * 2, h: q.h - INSET * 2 };
        assert.ok(inside(inner, { ...p, w: p.w + (p.kind === 'text' ? 0 : DEPTH), h: p.h + (p.kind === 'text' ? 0 : DEPTH) }), `${p.id} が ${q.id} の中にない`);
      });
    });
    const items = out.nodes.filter(x => /^m\.\d/.test(x.id));
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      assert.ok(gapOf(items[i], items[j]) >= 16, `${items[i].id} と ${items[j].id} が近い`);
    }
  });

  test('highlight は強調の色の丸で、名前は丸の中。ほかは灰の点と名前', () => {
    const n = byId(run({}).nodes);
    assert.deepEqual([n['m.1'].shape, n['m.1'].fill, n['m.1'].label], ['circle', 'accent', 'rerank']);
    assert.equal(n['m.1'].w, n['m.1'].h);
    const need = META.contentNeed(n['m.1'], [{ text: n['m.1'].label, size: n['m.1'].size }], false, META.MARGIN, META.textUnits); // 丸は ✓ を付けない（trace も active）
    assert.ok(need.w <= n['m.1'].w + 1 && need.h <= n['m.1'].h + 1);
    assert.deepEqual([n['m.2.dot'].shape, n['m.2.dot'].fill, n['m.2.dot'].tone], ['circle', 'gray', 'gray']); // solid は状態の線の色で塗るので灰の点にならない
    assert.deepEqual([n['m.2'].kind, n['m.2'].label, n['m.2'].align], ['text', 'キーワード検索', 'left']);
    assert.ok(n['m.2'].x > n['m.2.dot'].x + n['m.2.dot'].w);
  });

  test('quadrants の名前は区画の枠の札', () => {
    const n = byId(run({ quadrants: { tr: '目指す所' } }).nodes);
    assert.equal(n['m.q.tr'].label, '目指す所');
    assert.equal(n['m.q.tl'].label, undefined);
  });
});

describe('matrix: データの間違い', () => {
  test('軸・項目が無い・quadrant が違う・多すぎる', () => {
    assertFigureError(() => run({ xAxis: undefined }), [SCENE_FILE, '図 m', 'xAxis']);
    assertFigureError(() => run({ yAxis: { low: 'a' } }), [SCENE_FILE, '図 m', 'yAxis', 'high']);
    assertFigureError(() => run({ items: [] }), [SCENE_FILE, '図 m', 'items']);
    assertFigureError(() => run({ items: [{ label: 'a', quadrant: 'top' }] }), [SCENE_FILE, '図 m', 'items[0]', 'quadrant', 'tl']);
    const nine = Array.from({ length: 9 }, (_, i) => ({ label: `項目 ${i}`, quadrant: QS[i % 4] }));
    assertFigureError(() => run({ items: nine }), [SCENE_FILE, '図 m', 'items は 8 個まで', '9 個']);
    const four = Array.from({ length: 4 }, (_, i) => ({ label: `項目 ${i}`, quadrant: 'tl' }));
    assertFigureError(() => run({ items: four }), [SCENE_FILE, '図 m', 'tl', '3 個まで']);
    assertFigureError(() => run({ quadrants: { top: 'x' } }), [SCENE_FILE, '図 m', 'quadrants']);
  });
  test('置き場所に入らない', () => {
    assertFigureError(() => run({ area: [700, 270, 500, 600] }), [SCENE_FILE, '図 m', '置き場所に入らない']);
  });
});

describe('matrix: 決まった動き', () => {
  const stepOf = m => run({}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 区画 → 軸の矢印が伸びる → 軸の名前 → 項目が 1 つずつ（点と名前は一緒）', () => {
    const s = stepOf({ do: 'reveal', on: 'm', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('m.q.tl'), 0.2);
    assert.equal(s.motion.find(m => m.on === 'm.axis.r').do, 'grow');
    assert.ok(at('m.axis.r') >= at('m.q.br'));
    assert.ok(at('m.x.low') > at('m.axis.r'));
    assert.ok(at('m.1') > at('m.x.low'));
    for (let i = 2; i <= 5; i++) {
      assert.ok(at(`m.${i}`) > at(`m.${i - 1}`));
      assert.equal(at(`m.${i}.dot`), at(`m.${i}`));
    }
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'm.1'), 'highlight に波紋が無い');
  });

  test('trace（to: m.3）: その項目に波紋、今ここ', () => {
    const s = stepOf({ do: 'trace', on: 'm', to: 'm.3' });
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'm.3.dot'));
    assert.equal(s.set['m.3.dot'], 'active');
    assertFigureError(() => stepOf({ do: 'trace', on: 'm', to: 'm.9' }), [SCENE_FILE, '図 m', 'trace の to']);
  });
});
