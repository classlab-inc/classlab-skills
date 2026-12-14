// 型 overview（全体像）のテスト: 番号つきの箱を左から右へ並べ、グループを薄い面の帯で囲む。11 個以上は 2 段（元の tech の試し 03 overview）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear as linesClear, assertTracedEdges, gapOf } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const GROUPS = [
  { label: '取込み', steps: [{ label: '取得', who: 'Cron' }, { label: '切る', who: 'Worker' }, { label: '埋込む', who: 'API' }, { label: '保存', who: 'DB' }] },
  { label: '検索', steps: [{ label: '探す', who: 'API' }, { label: '選ぶ', who: 'API' }, { label: '答える', who: 'Claude' }] },
];
const OV = { id: 'o', type: 'overview', groups: GROUPS };
const run = (extra, sceneExtra) => expandOne(META, { ...OV, ...extra }, sceneExtra);
const many = n => [{ label: '前半', steps: Array.from({ length: Math.ceil(n / 2) }, (_, i) => `箱${i + 1}`) },
  { label: '後半', steps: Array.from({ length: Math.floor(n / 2) }, (_, i) => `箱${i + 1 + Math.ceil(n / 2)}`) }];
const notFrame = out => out.nodes.filter(n => n.kind !== 'frame');
const lines = out => linesClear(E, out, { skip: n => n.kind === 'frame' });
const inside = (box, fr, inset) => box.x - fr.x >= inset - 1e-6 && box.y - fr.y >= inset - 1e-6
  && fr.x + fr.w - (box.x + box.w + (box.kind === 'text' ? 0 : DEPTH)) >= inset - 1e-6 && fr.y + fr.h - (box.y + box.h + (box.kind === 'text' ? 0 : DEPTH)) >= inset - 1e-6;

describe('overview: 並べ方', () => {
  test('名前が決まる（箱 1〜n・n.who・帯 g1〜・g1.label、線 1-2〜）', () => {
    const out = run({});
    const ids = out.nodes.map(n => n.id);
    ['o.1', 'o.7', 'o.1.who', 'o.7.who', 'o.g1', 'o.g2', 'o.g1.label', 'o.g2.label'].forEach(id => assert.ok(ids.includes(id), `${id} が無い`));
    assert.deepEqual(out.edges.map(e => e.id), ['o.1-2', 'o.2-3', 'o.3-4', 'o.4-5', 'o.5-6', 'o.6-7']);
  });

  test('既定と決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [130, 300, 1700, 520];
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertInArea(run({ groups: many(16) }).nodes, META.FIGURE_AREA, DEPTH);
  });

  test('箱・字どうしが重ならない（帯の中で）。箱と字は帯の内側の線から 16px 以上、帯どうしは 24px 以上', () => {
    for (const out of [run({}), run({ groups: many(16) })]) {
      assertNoOverlap(notFrame(out), GAP, DEPTH);
      const frames = out.nodes.filter(n => n.kind === 'frame');
      for (let i = 0; i < frames.length; i++) for (let j = i + 1; j < frames.length; j++) assert.ok(gapOf(frames[i], frames[j]) >= GAP, `${frames[i].id} と ${frames[j].id} のすき間が ${gapOf(frames[i], frames[j])}px（${GAP}px 以上）`);
      notFrame(out).forEach(n => assert.ok(frames.some(f => inside(n, f, META.MARGIN.inset)), `${n.id} が帯の中にない`));
    }
  });

  test('左から右へ通し番号。番号は枠の上の札（lime）。箱の下に who（muted の字）', () => {
    const n = byId(run({}).nodes);
    for (let i = 2; i <= 7; i++) assert.ok(n[`o.${i}`].x > n[`o.${i - 1}`].x && n[`o.${i}`].y === n['o.1'].y);
    assert.equal(n['o.3'].tag, '3');
    assert.equal(n['o.3'].tagTone, 'lime');
    assert.equal(n['o.3.who'].label, 'API');
    assert.equal(n['o.3.who'].tone, 'muted');
    assert.ok(n['o.3.who'].y > n['o.3'].y + n['o.3'].h);
    assert.equal(n['o.g1'].fill, 'grayTint');
    assert.ok(n['o.g1'].x + n['o.g1'].w < n['o.5'].x && n['o.g2'].x < n['o.5'].x, '帯の切れ目がグループの切れ目でない');
  });

  test('11 個以上は 2 段（グループの切れ目で）。折り返しの線は 1 段目の右端の下から、2 段目の左端の上へ', () => {
    const out = run({ groups: many(16) }), n = byId(out.nodes), e = byId(out.edges);
    assert.equal(n['o.8'].y, n['o.1'].y);
    assert.ok(n['o.9'].y > n['o.1'].y + n['o.1'].h);
    assert.equal(n['o.9'].x, n['o.1'].x);
    const fold = e['o.8-9'];
    assert.deepEqual([fold.fromSide, fold.toSide, fold.via.length], ['b', 't', 2]);
    lines(out);
    // グループが 2 段にまたがるときは、2 段目に名前の無い続きの帯
    const one = run({ groups: [{ label: 'A', steps: Array.from({ length: 12 }, (_, i) => `箱${i + 1}`) }] });
    const m = byId(one.nodes);
    assert.ok(m['o.g1.more'] && !m['o.g1.more.label']);
    assert.ok(m['o.7'].y > m['o.6'].y);
    lines(one);
  });

  test('隣の箱は右向きの矢印。線が箱・字・札を横切らない', () => {
    const out = run({});
    const e = byId(out.edges);
    assert.equal(e['o.4-5'].fromSide, 'r');
    assert.equal(e['o.4-5'].toSide, 'l');
    lines(out);
    lines(run({ groups: many(16) }));
  });

  test('箱は字（と ✓ の分）より大きい', () => {
    notFrame(run({})).filter(n => n.kind === 'box').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('note は箱の中の 2 行目（sub）。who・note は省ける', () => {
    const out = run({ groups: [{ label: 'A', steps: [{ label: '取得', note: '毎朝 6 時' }, 'b', 'c', 'd'] }] });
    const n = byId(out.nodes);
    assert.equal(n['o.1'].sub, '毎朝 6 時');
    assert.ok(!n['o.1.who']);
  });

  test('edit・omit が効く', () => {
    const out = run({ edit: { 'o.2': { label: '細かく切る' } }, omit: ['o.7.who'] });
    assert.equal(byId(out.nodes)['o.2'].label, '細かく切る');
    assert.ok(!out.nodes.some(n => n.id === 'o.7.who'));
  });
});

describe('overview: データの間違い', () => {
  test('グループは 1〜5、箱の合計は 4〜20', () => {
    assertFigureError(() => run({ groups: [] }), [SCENE_FILE, '図 o', 'groups']);
    const six = Array.from({ length: 6 }, (_, i) => ({ label: `g${i}`, steps: ['a'] }));
    assertFigureError(() => run({ groups: six }), [SCENE_FILE, '図 o', 'groups は 5 個まで', '6 個']);
    assertFigureError(() => run({ groups: [{ label: 'A', steps: ['a', 'b', 'c'] }] }), [SCENE_FILE, '図 o', '4〜20', '3 個']);
    assertFigureError(() => run({ groups: many(21) }), [SCENE_FILE, '図 o', '4〜20', '21 個']);
  });
  test('label が無い・知らない項目', () => {
    assertFigureError(() => run({ groups: [{ steps: ['a', 'b', 'c', 'd'] }] }), [SCENE_FILE, '図 o', 'groups[0]', 'label']);
    assertFigureError(() => run({ groups: [{ label: 'A', steps: ['a', { who: 'x' }, 'c', 'd'] }] }), [SCENE_FILE, '図 o', 'groups[0].steps[1]', 'label']);
    assertFigureError(() => run({ groups: [{ label: 'A', steps: ['a', { label: 'b', url: 'x' }, 'c', 'd'] }] }), [SCENE_FILE, '図 o', 'groups[0].steps[1]', '知らない項目']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 600, 600] }), [SCENE_FILE, '図 o', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1720, 180] }), [SCENE_FILE, '図 o', '置き場所に入らない', '高さ']);
  });
});

describe('overview: 決まった動き', () => {
  const stepOf = (m, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 帯と名前 → 箱が左から順に出て、矢印が伸びる（次の帯は、その帯の最初の箱の前に出る）', () => {
    const s = stepOf({ do: 'reveal', on: 'o', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('o.g1'), 0.2);
    assert.ok(at('o.g1.label') >= 0.2 + 0.5, '帯の名前が、帯が出きる前に出る（pop の途中で帯からはみ出す）');
    for (let i = 2; i <= 7; i++) {
      assert.ok(at(`o.${i}`) > at(`o.${i - 1}`));
      assert.ok(at(`o.${i - 1}-${i}`) < at(`o.${i}`) + 0.01);
    }
    assert.ok(at('o.g2') > at('o.4') && at('o.g2') <= at('o.5'));
    assert.ok(at('o.1.who') >= at('o.1'));
    assert.equal(s.motion.find(m => m.on === 'o.1-2').do, 'grow');
  });

  test('trace（to: o.5）: 1〜4 は済み（✓）、5 が今ここ。通った線は光る（札は流さない）', () => {
    const s = stepOf({ do: 'trace', on: 'o', to: 'o.5' });
    [1, 2, 3, 4].forEach(i => assert.equal(s.set[`o.${i}`], 'done'));
    assert.equal(s.set['o.5'], 'active');
    assert.ok(!('o.6' in s.set));
    assertTracedEdges(s, ['o.1-2', 'o.2-3', 'o.3-4', 'o.4-5'], { packet: false });
    assert.ok(s.delay['o.5'] > s.delay['o.4']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'o', to: 'o.99' }), [SCENE_FILE, '図 o', 'to']);
  });

  test('trace（to なし）: 最後の箱まで', () => {
    const s = stepOf({ do: 'trace', on: 'o' });
    assert.equal(s.set['o.7'], 'active');
    assert.equal(s.set['o.6'], 'done');
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...OV }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'o' }] }, { caption: '二', motion: [{ do: 'trace', on: 'o', to: 'o.3' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
  });
});
