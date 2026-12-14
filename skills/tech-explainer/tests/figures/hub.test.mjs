// 型 hub（ハブ）のテスト: 左に入口のカード、真ん中に大きな丸、右に出口のカード。左から丸へ、丸から右へ折れ線の矢印。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertTracedEdges, assertLinesClear, assertPacketClear, PACKET_BOX } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const FIG = {
  id: 'h', type: 'hub',
  inputs: [{ label: 'Claude Code', icon: 'terminal' }, { label: 'Cursor', icon: 'pencil' }, { label: 'Slack', icon: 'chat' }],
  center: { title: 'MCP サーバー', sub: '探す・読む・書く' },
  outputs: [{ label: 'portal API', icon: 'api' }, { label: 'Asana', icon: 'plan' }, { label: 'GitHub', icon: 'branch' }, { label: 'DB', icon: 'database' }],
  inputsLabel: '使う道具', outputsLabel: 'つながる先',
};
const run = (extra, sceneExtra) => expandOne(META, { ...FIG, ...extra }, sceneExtra);
const cy = n => n.y + n.h / 2;

describe('hub: 並べ方', () => {
  test('名前が決まる（丸 center、入口 in.1〜n、出口 out.1〜n、見出し head.in・head.out、線 in.n-center・center-out.n）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      'h.center', 'h.head.in', 'h.head.out', 'h.in.1', 'h.in.2', 'h.in.3', 'h.out.1', 'h.out.2', 'h.out.3', 'h.out.4',
    ]);
    assert.deepEqual(out.edges.map(e => e.id).sort(), [
      'h.center-out.1', 'h.center-out.2', 'h.center-out.3', 'h.center-out.4', 'h.in.1-center', 'h.in.2-center', 'h.in.3-center',
    ]);
  });

  test('既定の置き場所と、決めた置き場所に収まる。箱どうしが重ならない', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    assertNoOverlap(run({}).nodes, GAP, DEPTH);
    const area = [100, 270, 1420, 600]; // 英数字の多いカード（Claude Code・portal API）と丸の字の分。1300 では「置き場所に入らない（幅）」
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertNoOverlap(run({ area }).nodes, GAP, DEPTH);
  });

  test('左に入口・真ん中に丸（円・強調の塗り）・右に出口。入口と出口は縦に上から、アイコンを左にした横長のカード', () => {
    const n = byId(run({}).nodes), c = n['h.center'];
    assert.equal(c.shape, 'circle');
    assert.equal(c.w, c.h);
    assert.equal(c.fill, 'accent');
    for (let i = 1; i <= 3; i++) {
      assert.ok(n[`h.in.${i}`].x + n[`h.in.${i}`].w < c.x, `入口 ${i} が丸の左にない`);
      assert.equal(n[`h.in.${i}`].layout, 'row');
      if (i > 1) assert.ok(n[`h.in.${i}`].y > n[`h.in.${i - 1}`].y);
    }
    for (let i = 1; i <= 4; i++) assert.ok(n[`h.out.${i}`].x > c.x + c.w, `出口 ${i} が丸の右にない`);
    assert.ok(n['h.head.in'].y + n['h.head.in'].h <= n['h.in.1'].y);
    assert.equal(n['h.head.in'].tone, 'muted');
  });

  test('線は左から右へ（入口の右の辺 → 丸の左、丸の右 → 出口の左の辺）。丸に入る所は縦に散らばる。線が箱を横切らない', () => {
    const out = run({}), e = byId(out.edges), n = byId(out.nodes);
    assert.deepEqual([e['h.in.1-center'].fromSide, e['h.in.1-center'].toSide], ['r', 'l']);
    assert.deepEqual([e['h.center-out.1'].fromSide, e['h.center-out.1'].toSide], ['r', 'l']);
    const ys = [1, 2, 3].map(i => (e[`h.in.${i}-center`].via ? e[`h.in.${i}-center`].via.slice(-1)[0][1] : cy(n[`h.in.${i}`])));
    assert.ok(ys[0] < ys[1] && ys[1] < ys[2], '丸に入る高さが上から順でない');
    ys.forEach(y => assert.ok(y > n['h.center'].y + 40 && y < n['h.center'].y + n['h.center'].h - 40));
    assertLinesClear(E, out);
  });

  test('箱は字より大きい（丸は内側の四角で）', () => {
    run({}).nodes.filter(n => n.kind === 'box').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('入口が 1 つなら線はまっすぐ。見出しを省ける。edit・omit が効く', () => {
    const out = run({ inputs: ['Claude Code'], inputsLabel: undefined, outputsLabel: undefined });
    assert.equal(byId(out.edges)['h.in.1-center'].via, undefined);
    assert.ok(!out.nodes.some(n => n.id.startsWith('h.head')));
    const o2 = run({ edit: { 'h.in.2': { label: 'Cursor（AI）' } }, omit: ['h.out.4'] });
    assert.equal(byId(o2.nodes)['h.in.2'].label, 'Cursor（AI）');
    assert.ok(!o2.edges.some(e => e.id === 'h.center-out.4'));
  });
});

describe('hub: データの間違い', () => {
  test('inputs・center・outputs が無い。数が多すぎる（5 個まで）', () => {
    assertFigureError(() => run({ inputs: [] }), [SCENE_FILE, '図 h', 'inputs']);
    assertFigureError(() => run({ center: undefined }), [SCENE_FILE, '図 h', 'center']);
    assertFigureError(() => run({ outputs: undefined }), [SCENE_FILE, '図 h', 'outputs']);
    assertFigureError(() => run({ inputs: ['a', 'b', 'c', 'd', 'e', 'f'] }), [SCENE_FILE, '図 h', 'inputs は 5 個まで', '6 個']);
  });
  test('知らないアイコン・空の字', () => {
    assertFigureError(() => run({ inputs: [{ label: 'a', icon: 'nope' }] }), [SCENE_FILE, '図 h', 'inputs[0]', 'icon', 'nope']);
    assertFigureError(() => run({ outputs: [''] }), [SCENE_FILE, '図 h', 'outputs[0]']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 600, 600] }), [SCENE_FILE, '図 h', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 300] }), [SCENE_FILE, '図 h', '置き場所に入らない', '高さ']);
  });
});

describe('hub: 決まった動き', () => {
  const stepOf = (m, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 入口が順に出る → 線が真ん中に集まる → 丸が出る → 右へ線が広がって出口が出る', () => {
    const s = stepOf({ do: 'reveal', on: 'h', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.ok(at('h.in.2') > at('h.in.1') && at('h.in.3') > at('h.in.2'));
    assert.ok(at('h.in.1-center') > at('h.in.3'));
    assert.ok(at('h.center') >= at('h.in.1-center'));
    assert.ok(at('h.center-out.1') > at('h.center'));
    assert.ok(at('h.out.1') > at('h.center-out.1'));
    assert.equal(s.set['h.in.1-center'], 'plain');
  });

  test('trace: 入口から丸へ札が集まり（丸は波紋で active→done）、丸から出口へ広がる。to・from で 1 本だけ', () => {
    const s = stepOf({ do: 'trace', on: 'h' });
    for (let i = 1; i <= 3; i++) assert.equal(s.set[`h.in.${i}`], 'done');
    assert.equal(s.set['h.center'], 'done');
    for (let i = 1; i <= 4; i++) assert.equal(s.set[`h.out.${i}`], 'active');
    assert.ok(s.delay['h.out.1'] > s.delay['h.center']);
    assertTracedEdges(s, ['h.in.1-center', 'h.in.2-center', 'h.in.3-center', 'h.center-out.1', 'h.center-out.4']);
    const one = stepOf({ do: 'trace', on: 'h', from: 'h.in.2', to: 'h.out.3' });
    assert.deepEqual(Object.keys(one.set).filter(k => !k.includes('-')).sort(), ['h.center', 'h.in.2', 'h.out.3']);
    assertFigureError(() => stepOf({ do: 'trace', on: 'h', to: 'h.in.1' }), [SCENE_FILE, '図 h', 'to']);
  });

  // 丸から出る線は丸の外の四角の角から出るので、札は ease: 'out'（fitPacket が同じ ease で確かめる）。入る線は inOut で確かめる
  test('trace の札（アイコン）は線の途中で箱に重ならない。出る線は ease out。字の札が収まらないと止まる', () => {
    const out = run({});
    assertPacketClear(E, out, out.edges.filter(e => e.id.endsWith('-center')).map(e => e.id), PACKET_BOX.icon);
    const s = stepOf({ do: 'trace', on: 'h' });
    assert.equal(s.motion.find(m => m.do === 'packet' && m.on === 'h.center-out.1').ease, 'out');
    assertFigureError(() => stepOf({ do: 'trace', on: 'h', text: 'ツールの呼び出しの結果を返す' }), [SCENE_FILE, '図 h', '収まらない']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...FIG }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'h' }] }, { caption: '二', motion: [{ do: 'trace', on: 'h' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
  });
});
