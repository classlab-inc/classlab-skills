// 型 funnel（絞り込み・ファネル）のテスト: 上ほど広い台形（下が狭い）を真ん中にそろえて縦に積む。段の中に名前と数。
// 元の tech（ギャラリー 25）: 上の段ほど淡い色・下の段ほど濃い色、斜めの辺は段をまたいで 1 本の線にそろう。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError } from '../helpers/figures.mjs';

const { META, EP } = engine();
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const STAGES = [
  { label: '全部のかたまり', value: 12000 },
  { label: '近い候補', value: 100 },
  { label: '並べ直した上位', value: 10 },
  { label: 'AI に渡す', value: 3 },
];
const FUNNEL = { id: 'f', type: 'funnel', stages: STAGES, unit: '件' };
const run = (extra, sceneExtra) => expandOne(META, { ...FUNNEL, ...extra }, sceneExtra);
const ids = ['f.1', 'f.2', 'f.3', 'f.4'];
// 水色の系統の濃淡（淡い → 濃い）と、テーマの色の明るさ（相対輝度の重み）
const LADDER = ['white', 'accentTint', 'accent', 'accentDeep', 'ink'];
const lum = f => { const [r, g, b] = EP.lib.rgbOf(EP.lib.tintColor(f)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

describe('funnel: 並べ方', () => {
  test('名前が決まる（段 1〜n。線は無い）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id), ids);
    assert.deepEqual(out.edges, []);
  });

  test('既定の置き場所と、決めた置き場所に収まる（厚みを含む）／段どうしが重ならない', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [300, 300, 1200, 520];
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertNoOverlap(run({}).nodes, GAP, DEPTH);
    assertNoOverlap(run({ area }).nodes, GAP, DEPTH);
  });

  test('下が狭い台形を、上から広い順に真ん中へそろえて積む', () => {
    const ns = run({}).nodes;
    ns.forEach(n => assert.equal(n.shape, 'trapezoid-down'));
    const cx = ns.map(n => n.x + n.w / 2);
    cx.forEach(c => assert.ok(Math.abs(c - cx[0]) <= 1, `真ん中がそろわない: ${cx.join(',')}`));
    for (let i = 1; i < ns.length; i++) {
      assert.ok(ns[i].w < ns[i - 1].w, `段 ${i + 1} が上の段より広い`);
      assert.ok(ns[i].y > ns[i - 1].y);
    }
  });

  test('斜めの辺が段をまたいで 1 本の線にそろう（上の段の下の端の延長に、下の段の上の端が乗る）', () => {
    const ns = run({}).nodes, slope = EP.lib.trapSlant(ns[0].h) / ns[0].h;
    for (let i = 1; i < ns.length; i++) {
      const a = ns[i - 1], b = ns[i];
      const expect = a.x + slope * (b.y - a.y); // 上の段の左の斜めの辺を、下の段の上の端の高さまで伸ばした所
      assert.ok(Math.abs(b.x - expect) <= 1, `段 ${i + 1} の左の端 ${b.x} / 斜めの線の上 ${expect.toFixed(1)}`);
    }
  });

  test('段の中に名前と数（数は 3 桁ごとに区切り、unit を付ける）', () => {
    const n = byId(run({}).nodes);
    assert.match(n['f.1'].label, /^全部のかたまり\s+12,000 件$/);
    assert.match(n['f.4'].label, /^AI に渡す\s+3 件$/);
    const noValue = byId(run({ stages: [{ label: 'A' }, { label: 'B', value: '〇〇件' }] }).nodes);
    assert.equal(noValue['f.1'].label, 'A');
    assert.match(noValue['f.2'].label, /^B\s+〇〇件$/);
  });

  test('塗り: 上の段ほど淡く、下の段ほど濃い（いちばん下は ink）', () => {
    const fills = run({}).nodes.map(n => n.fill);
    assert.equal(fills[0], 'accentTint');
    assert.equal(fills[fills.length - 1], 'ink');
    assert.equal(new Set(fills).size, fills.length, `同じ塗りが続く: ${fills.join(',')}`);
  });

  // 元の絵（ギャラリー 25）は淡い水色から濃い紺へ同じ系統で濃くなる。灰（muted）を挟むと、使われていない段（idle・dim）と同じ見た目になる
  test('塗り: 段の数 2〜5 のどれも、水色の系統の濃淡だけで上から下へ単調に濃くなる（灰を挟まない）', () => {
    for (let k = 2; k <= 5; k++) {
      const stages = Array.from({ length: k }, (_, i) => ({ label: `段 ${i + 1}` }));
      const fills = run({ stages }).nodes.map(n => n.fill);
      fills.forEach(f => assert.ok(LADDER.includes(f), `${k} 段: 水色の系統でない塗り ${f}`));
      for (let i = 1; i < k; i++) {
        assert.ok(LADDER.indexOf(fills[i]) > LADDER.indexOf(fills[i - 1]), `${k} 段: ${fills.join(',')} が濃さの順でない`);
        assert.ok(lum(fills[i]) < lum(fills[i - 1]), `${k} 段: 段 ${i + 1}（${fills[i]}）が上の段より明るい`);
      }
    }
  });

  test('段の字は狭い辺の内側に収まる（build の「箱が小さいかもしれない」が出ない）', () => {
    run({}).nodes.forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('edit・omit が効く', () => {
    const out = run({ edit: { 'f.2': { label: '直した' } }, omit: ['f.4'] });
    assert.equal(byId(out.nodes)['f.2'].label, '直した');
    assert.equal(byId(out.nodes)['f.4'], undefined);
  });
});

describe('funnel: データの間違い', () => {
  test('段が多すぎる（5 個まで）・少なすぎる（2 個から）・無い', () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ label: `段 ${i + 1}` }));
    assertFigureError(() => run({ stages: six }), [SCENE_FILE, '図 f', 'stages は 5 個まで', '6 個']);
    assertFigureError(() => run({ stages: [{ label: 'A' }] }), [SCENE_FILE, '図 f', 'stages', '2']);
    assertFigureError(() => run({ stages: undefined }), [SCENE_FILE, '図 f', 'stages']);
  });
  test('label が無い・value が数でも文字でもない・知らない項目', () => {
    assertFigureError(() => run({ stages: [{ value: 3 }, { label: 'B' }] }), [SCENE_FILE, '図 f', 'stages[0]', 'label']);
    assertFigureError(() => run({ stages: [{ label: 'A', value: true }, { label: 'B' }] }), [SCENE_FILE, '図 f', 'stages[0].value']);
    assertFigureError(() => run({ stages: [{ label: 'A', note: 'x' }, { label: 'B' }] }), [SCENE_FILE, '図 f', 'stages[0]', 'note']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [300, 270, 420, 600] }), [SCENE_FILE, '図 f', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [300, 300, 1200, 200] }), [SCENE_FILE, '図 f', '置き場所に入らない', '高さ']);
  });
});

describe('funnel: 決まった動き', () => {
  const stepOf = m => run({}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 上の段から 1 つずつ出る', () => {
    const s = stepOf({ do: 'reveal', on: 'f', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do === 'pop').at;
    assert.equal(at('f.1'), 0.2);
    for (let i = 2; i <= 4; i++) assert.ok(at(`f.${i}`) > at(`f.${i - 1}`));
  });

  test('trace（to: f.3）: 上の段から順に済み、着いた段は今ここ。その下は変えない', () => {
    const s = stepOf({ do: 'trace', on: 'f', to: 'f.3' });
    assert.equal(s.set['f.1'], 'done');
    assert.equal(s.set['f.2'], 'done');
    assert.equal(s.set['f.3'], 'active');
    assert.equal(s.set['f.4'], undefined);
    assert.ok(s.delay['f.2'] > s.delay['f.1'] && s.delay['f.3'] > s.delay['f.2']);
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'f.3'));
  });

  test('trace（to なし）: いちばん下まで。知らない段はエラー', () => {
    assert.equal(stepOf({ do: 'trace', on: 'f' }).set['f.4'], 'active');
    assertFigureError(() => stepOf({ do: 'trace', on: 'f', to: 'f.9' }), [SCENE_FILE, '図 f', 'trace の to']);
  });

  test('normalizeScene のあとの motion は今の部品だけ', () => {
    const s = stepOf({ do: 'reveal', on: 'f' });
    s.motion.forEach(m => assert.ok(['pop', 'ripple', 'grow'].includes(m.do), m.do));
  });
});
