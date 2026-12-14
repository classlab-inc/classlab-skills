// 型 flow（処理の流れ。flow〈業務の流れ図〉と steps〈導入の流れ〉をまとめる）のテスト:
// 左から右へ工程の箱を矢印でつなぐ。highlight は範囲の箱を淡い強調で塗り、上に角かっこと字。tags で STEP の札の並び（dir: 'down' で縦）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertTracedEdges, assertLinesClear } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const STEPS = [{ label: 'push', icon: 'branch' }, { label: 'テスト', icon: 'check' }, { label: 'ビルド', icon: 'blocks' }, { label: 'デプロイ', icon: 'cloud' }, { label: '本番確認', icon: 'eye' }];
const FIG = { id: 'f', type: 'flow', steps: STEPS, highlight: { from: 2, to: 4, label: 'CI が自動で進める' }, caption: '人がするのは push と確かめだけです' };
const TAGS = { id: 'f', type: 'flow', tags: true, lastLabel: 'START', steps: [{ label: 'ヒアリング', sub: '今の業務を伺う' }, { label: '設計', sub: '効果を試算' }, { label: '試験導入', sub: '一部で確認' }, { label: '本格導入', sub: '定着を支援' }] };
const run = (extra, sceneExtra, base) => expandOne(META, { ...(base || FIG), ...extra }, sceneExtra);
const cx = n => n.x + n.w / 2;

describe('flow: 並べ方（工程の箱）', () => {
  test('名前が決まる（工程 1〜n、線 1-2…、角かっこ hl と字 hl.label、下の字 caption）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['f.1', 'f.2', 'f.3', 'f.4', 'f.5', 'f.caption', 'f.hl.label']);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['f.1-2', 'f.2-3', 'f.3-4', 'f.4-5', 'f.hl']);
  });

  test('既定と決めた置き場所に収まる。箱どうしが重ならない', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlap(run({}).nodes, GAP, DEPTH);
    const area = [100, 270, 1300, 600], four = { area, steps: STEPS.slice(0, 4), highlight: { from: 2, to: 3, label: '自動' } };
    assertInArea(run(four).nodes, area, DEPTH);
    assertNoOverlap(run(four).nodes, GAP, DEPTH);
  });

  test('左から右へ 1 列（同じ大きさ・同じ高さ）。highlight の範囲だけ淡い強調の塗り。角かっこは範囲の箱の上', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges);
    for (let i = 2; i <= 5; i++) {
      assert.ok(n[`f.${i}`].x > n[`f.${i - 1}`].x + n[`f.${i - 1}`].w);
      assert.equal(n[`f.${i}`].y, n['f.1'].y);
      assert.equal(n[`f.${i}`].w, n['f.1'].w);
    }
    assert.deepEqual([1, 2, 3, 4, 5].map(i => n[`f.${i}`].fill), [undefined, 'accentTint', 'accentTint', 'accentTint', undefined]);
    assert.deepEqual([e['f.hl'].from, e['f.hl'].to, e['f.hl'].fromSide, e['f.hl'].toSide, e['f.hl'].arrow, e['f.hl'].tone], ['f.2', 'f.4', 't', 't', 'none', 'accent']);
    assert.ok(n['f.hl.label'].y + n['f.hl.label'].h < e['f.hl'].via[0][1], '角かっこの字が角かっこの上にない');
    assert.ok(Math.abs(cx(n['f.hl.label']) - (cx(n['f.2']) + cx(n['f.4'])) / 2) < 2, '角かっこの字が範囲の真ん中にない');
    assert.ok(n['f.caption'].y > n['f.1'].y + n['f.1'].h, '下の字が箱の下にない');
    assert.equal(n['f.caption'].tone, 'muted');
  });

  test('線は右向きの矢印（右の辺 → 左の辺）。線が箱と札を横切らない', () => {
    const out = run({}), e = byId(out.edges);
    assert.deepEqual([e['f.1-2'].from, e['f.1-2'].to, e['f.1-2'].fromSide, e['f.1-2'].toSide], ['f.1', 'f.2', 'r', 'l']);
    assertLinesClear(E, out);
  });

  test('箱は字（とアイコン）より大きい', () => {
    run({}).nodes.filter(n => n.kind === 'box').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('highlight・caption を省ける。edit・omit が効く', () => {
    const out = run({ highlight: undefined, caption: undefined });
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['f.1', 'f.2', 'f.3', 'f.4', 'f.5']);
    const o2 = run({ edit: { 'f.3': { sub: 'Docker' } }, omit: ['f.caption'] });
    assert.equal(byId(o2.nodes)['f.3'].sub, 'Docker');
    assert.equal(byId(o2.nodes)['f.caption'], undefined);
  });
});

describe('flow: 並べ方（STEP の札 tags）', () => {
  test('横（既定）: 札が左から右へ矢印でつながり、下に工程名と説明。札の塗りは後ろほど濃く、最後は ink', () => {
    const out = run({}, undefined, TAGS), n = byId(out.nodes);
    assert.deepEqual(out.nodes.map(x => x.id).sort(), ['f.1', 'f.1.sub', 'f.1.title', 'f.2', 'f.2.sub', 'f.2.title', 'f.3', 'f.3.sub', 'f.3.title', 'f.4', 'f.4.sub', 'f.4.title']);
    assert.deepEqual([1, 2, 3, 4].map(i => n[`f.${i}`].label), ['STEP 1', 'STEP 2', 'STEP 3', 'START']);
    assert.equal(n['f.4'].fill, 'ink');
    assert.equal(n['f.1'].fill, 'accentTint');
    assert.ok(n['f.1.title'].y > n['f.1'].y + n['f.1'].h && n['f.1.sub'].y > n['f.1.title'].y);
    assert.equal(n['f.1.sub'].tone, 'muted');
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlap(out.nodes, GAP, DEPTH);
    assertLinesClear(E, out);
  });

  test('縦（dir: down）: 札が上から下へ、右に工程名と説明', () => {
    const out = run({ dir: 'down', area: [960, 260, 880, 620] }, undefined, TAGS), n = byId(out.nodes);
    assert.ok(n['f.2'].y > n['f.1'].y + n['f.1'].h);
    assert.equal(n['f.2'].x, n['f.1'].x);
    assert.ok(n['f.1.title'].x > n['f.1'].x + n['f.1'].w);
    assert.deepEqual([byId(out.edges)['f.1-2'].fromSide, byId(out.edges)['f.1-2'].toSide], ['b', 't']);
    assertInArea(out.nodes, [960, 260, 880, 620], DEPTH);
    assertNoOverlap(out.nodes, GAP, DEPTH);
    assertLinesClear(E, out);
  });

  test('tags に文字の配列を書くと、その字の札になる（数が違うとエラー）', () => {
    const out = run({ tags: ['聞く', '作る', '試す', '使う'], lastLabel: undefined }, undefined, TAGS);
    assert.equal(byId(out.nodes)['f.2'].label, '作る');
    assertFigureError(() => run({ tags: ['a'] }, undefined, TAGS), [SCENE_FILE, '図 f', 'tags', '4']);
  });
});

describe('flow: データの間違い', () => {
  test('steps が無い・少ない・多い（2〜6 個）', () => {
    assertFigureError(() => run({ steps: undefined }), [SCENE_FILE, '図 f', 'steps']);
    assertFigureError(() => run({ steps: ['a'], highlight: undefined }), [SCENE_FILE, '図 f', 'steps', '2']);
    assertFigureError(() => run({ steps: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), [SCENE_FILE, '図 f', 'steps は 6 個まで', '7 個']);
  });
  test('highlight の範囲が違う・知らないアイコン・知らない dir', () => {
    assertFigureError(() => run({ highlight: { from: 4, to: 2 } }), [SCENE_FILE, '図 f', 'highlight', '1〜5']);
    assertFigureError(() => run({ steps: [{ label: 'a', icon: 'nope' }, 'b'], highlight: undefined }), [SCENE_FILE, '図 f', 'steps[0]', 'icon', 'nope']);
    assertFigureError(() => run({ dir: 'up' }), [SCENE_FILE, '図 f', 'dir']);
  });
  test('置き場所に入らない', () => {
    assertFigureError(() => run({ area: [100, 270, 700, 600] }), [SCENE_FILE, '図 f', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 200] }), [SCENE_FILE, '図 f', '置き場所に入らない', '高さ']);
  });
});

describe('flow: 決まった動き', () => {
  const stepOf = (m, extra, base) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }, base).steps[0];

  test('reveal: 箱が順に出て線が伸びる → 角かっこが伸びて字が出る → 下の字', () => {
    const s = stepOf({ do: 'reveal', on: 'f', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('f.1'), 0.2);
    for (let i = 2; i <= 5; i++) {
      assert.ok(at(`f.${i - 1}-${i}`) > at(`f.${i - 1}`));
      assert.ok(at(`f.${i}`) > at(`f.${i - 1}-${i}`));
    }
    assert.ok(at('f.hl') > at('f.5'));
    assert.ok(at('f.hl.label') > at('f.hl'));
    assert.ok(at('f.caption') > at('f.hl'));
    const t = stepOf({ do: 'reveal', on: 'f' }, {}, TAGS);
    assert.ok(t.motion.some(m => m.on === 'f.1.title'));
  });

  test('trace: 札が左から右へ通り抜け、通った箱は done、着いた箱は active。from・to で途中だけ', () => {
    const s = stepOf({ do: 'trace', on: 'f' });
    for (let i = 1; i <= 4; i++) assert.equal(s.set[`f.${i}`], 'done');
    assert.equal(s.set['f.5'], 'active');
    assert.ok(s.delay['f.5'] > s.delay['f.4']);
    assertTracedEdges(s, ['f.1-2', 'f.2-3', 'f.3-4', 'f.4-5']);
    const part = stepOf({ do: 'trace', on: 'f', from: 'f.2', to: 'f.4' });
    assert.deepEqual(Object.keys(part.set).filter(k => !k.includes('-')).sort(), ['f.2', 'f.3', 'f.4']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'f', from: 'f.4', to: 'f.2' }), [SCENE_FILE, '図 f', 'from', 'to']);
  });

  test('trace の札の字が線に収まらないと止まる', () => {
    assertFigureError(() => stepOf({ do: 'trace', on: 'f', text: 'コミットの差分を送る' }), [SCENE_FILE, '図 f', '収まらない']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...FIG }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'f' }] }, { caption: '二', motion: [{ do: 'trace', on: 'f' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
  });
});
