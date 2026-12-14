// 型 screen（画面の略図）のテスト: ブラウザの枠（丸 3 つと URL の帯）の中を上・左・本体などの区画に分け、区画は灰の線と面だけ
// （字は描かない）。区画を番号の札で指し、画面の右に番号つきの説明を並べる（元の tech の試し 08）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, gapOf } from '../helpers/figures.mjs';

const { META } = engine();
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const INSET = META.MARGIN.inset;
const AREAS = [
  { label: '上の帯', pos: 'header', kind: 'nav' },
  { label: '絞り込み', pos: 'left', kind: 'form' },
  { label: 'アカウントの一覧', pos: 'main', kind: 'table' },
];
const CALLOUTS = [
  { n: 1, text: '状態で絞り込む', area: '絞り込み' },
  { n: 2, text: '［編集］でしきい値を変える', area: 'アカウントの一覧' },
];
const SCR = { id: 's', type: 'screen', areas: AREAS, callouts: CALLOUTS };
const run = (extra, sceneExtra) => expandOne(META, { ...SCR, ...extra }, sceneExtra);
const contains = (c, b, d) => b.x - c.x >= INSET - 0.5 && b.y - c.y >= INSET - 0.5
  && c.x + c.w - (b.x + b.w + d) >= INSET - 0.5 && c.y + c.h - (b.y + b.h + d) >= INSET - 0.5;
const depthOf = n => (n.kind === 'frame' || n.kind === 'text' || n.solid ? 0 : DEPTH);

describe('screen: 並べ方', () => {
  test('名前が決まる（window・dot.1〜3・url・区画 area.N と中の線 area.N.k・説明 n と番号の丸 n.num）', () => {
    const ids = run({}).nodes.map(n => n.id);
    ['s.window', 's.dot.1', 's.dot.2', 's.dot.3', 's.url', 's.area.1', 's.area.2', 's.area.3', 's.1', 's.1.num', 's.2', 's.2.num']
      .forEach(id => assert.ok(ids.includes(id), `${id} が無い`));
    assert.ok(ids.some(id => /^s\.area\.3\.\d+$/.test(id)), '本体の区画の中の線が無い');
    assert.deepEqual(run({}).edges, []);
  });

  test('既定と決めた置き場所に収まる。ブラウザの枠は左、説明は右', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 280, 1500, 580];
    assertInArea(run({ area }).nodes, area, DEPTH);
    const n = byId(run({}).nodes);
    assert.ok(n['s.1'].x > n['s.window'].x + n['s.window'].w);
    assert.ok(n['s.1.num'].x > n['s.window'].x + n['s.window'].w);
  });

  test('枠の中のものは枠の内側の線から 16px 以上。区画の中のものは区画の中', () => {
    const out = run({}), n = byId(out.nodes), win = n['s.window'];
    out.nodes.filter(x => /^s\.(dot|url|area)/.test(x.id)).forEach(x => assert.ok(contains(win, x, depthOf(x)), `${x.id} が枠の中にない`));
    out.nodes.filter(x => /^s\.area\.\d+\.\d+$/.test(x.id)).forEach(x => {
      const a = n[x.id.split('.').slice(0, 3).join('.')];
      assert.ok(contains(a, x, depthOf(x)), `${x.id} が ${a.id} の中にない`);
    });
  });

  test('同じ入れ物の中で隣どうしは 24px 以上空く（区画どうし・区画の中の線どうし・説明どうし）', () => {
    const out = run({}), groups = {};
    out.nodes.filter(x => x.id !== 's.window').forEach(x => {
      const key = /^s\.area\.\d+\.\d+$/.test(x.id) ? x.id.split('.').slice(0, 3).join('.') : /^s\.(area\.\d+|dot|url)/.test(x.id) ? 'window' : 'right';
      (groups[key] = groups[key] || []).push(x);
    });
    Object.values(groups).forEach(g => assertNoOverlap(g, GAP, DEPTH));
  });

  test('区画は灰の面（字を描かない）。説明のある区画には番号の札', () => {
    const n = byId(run({}).nodes);
    [1, 2, 3].forEach(i => {
      const a = n[`s.area.${i}`];
      assert.deepEqual([a.kind, a.fill, a.tone], ['frame', 'grayTint', 'gray']);
    });
    assert.equal(n['s.area.1'].label, undefined);
    assert.equal(n['s.area.2'].label, '1');
    assert.equal(n['s.area.3'].label, '2');
    assert.equal(n['s.area.2'].tagTone, 'lime');
  });

  test('区画の場所: header は上いっぱい、left は左、main は残り', () => {
    const n = byId(run({}).nodes), h = n['s.area.1'], l = n['s.area.2'], m = n['s.area.3'];
    assert.ok(h.y < l.y && h.y < m.y);
    assert.ok(h.w >= l.w + m.w);
    assert.ok(l.x < m.x);
    assert.equal(l.y, m.y);
    assert.ok(gapOf(l, m) >= GAP && gapOf(h, l) >= GAP);
  });

  test('pos を % の "x,y,w,h" で書ける', () => {
    const n = byId(run({ areas: [{ label: 'A', pos: '0,0,50,100', kind: 'card' }, { label: 'B', pos: '60,0,40,40', kind: 'button' }], callouts: [{ n: 1, text: 'a', area: 'A' }] }).nodes);
    assert.ok(n['s.area.2'].x > n['s.area.1'].x + n['s.area.1'].w);
  });

  test('説明は番号の丸（強調の色）と太い字。丸は字の左、上から番号の順', () => {
    const n = byId(run({}).nodes);
    assert.deepEqual([n['s.1.num'].shape, n['s.1.num'].fill, n['s.1.num'].label], ['circle', 'accent', '1']);
    assert.deepEqual([n['s.2'].kind, n['s.2'].label, n['s.2'].align], ['text', '［編集］でしきい値を変える', 'left']);
    assert.ok(n['s.2'].y > n['s.1'].y);
    assert.ok(Math.abs(n['s.1'].y + n['s.1'].h / 2 - (n['s.1.num'].y + n['s.1.num'].h / 2)) <= 1);
  });
});

describe('screen: データの間違い', () => {
  test('区画・説明の数、知らない pos・kind・area、番号の重なり、device', () => {
    assertFigureError(() => run({ areas: [AREAS[0]] }), [SCENE_FILE, '図 s', 'areas', '2']);
    assertFigureError(() => run({ callouts: [] }), [SCENE_FILE, '図 s', 'callouts']);
    const seven = Array.from({ length: 7 }, (_, i) => ({ n: i + 1, text: `説明 ${i}`, area: '上の帯' }));
    assertFigureError(() => run({ callouts: seven }), [SCENE_FILE, '図 s', 'callouts は 6 個まで', '7 個']);
    assertFigureError(() => run({ areas: [AREAS[0], { label: 'x', pos: 'middle' }] }), [SCENE_FILE, '図 s', 'areas[1].pos']);
    assertFigureError(() => run({ areas: [AREAS[0], { label: 'x', pos: 'main', kind: 'video' }] }), [SCENE_FILE, '図 s', 'areas[1].kind']);
    assertFigureError(() => run({ callouts: [{ n: 1, text: 'a', area: '無い' }] }), [SCENE_FILE, '図 s', 'callouts[0].area', '無い']);
    assertFigureError(() => run({ callouts: [{ n: 1, text: 'a', area: '上の帯' }, { n: 1, text: 'b', area: '絞り込み' }] }), [SCENE_FILE, '図 s', 'callouts[1].n']);
    assertFigureError(() => run({ device: 'phone' }), [SCENE_FILE, '図 s', 'device']);
  });
  test('置き場所に入らない・説明が長すぎる', () => {
    assertFigureError(() => run({ area: [100, 280, 700, 580] }), [SCENE_FILE, '図 s', '置き場所に入らない']);
    assertFigureError(() => run({ callouts: [{ n: 1, text: 'とても長い説明の字がここに入っていて右の列に入りきらない', area: '上の帯' }] }), [SCENE_FILE, '図 s', 'callouts[0]', '入らない']);
  });
});

describe('screen: 決まった動き', () => {
  const stepOf = m => run({}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 枠 → 丸と URL → 区画（中の線と一緒）→ 説明が 1 つずつ（区画に波紋 → 番号の丸 → 字）', () => {
    const s = stepOf({ do: 'reveal', on: 's', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do === 'pop').at;
    const rip = id => s.motion.find(m => m.on === id && m.do === 'ripple').at;
    assert.equal(at('s.window'), 0.2);
    assert.ok(at('s.url') > at('s.window'));
    assert.ok(at('s.area.1') > at('s.url') && at('s.area.2') > at('s.area.1'));
    s.motion.filter(m => /^s\.area\.3\.\d+$/.test(m.on)).forEach(m => assert.ok(m.at >= at('s.area.3')));
    assert.ok(rip('s.area.2') > at('s.area.3'));
    assert.ok(at('s.1.num') >= rip('s.area.2') && at('s.1') > at('s.1.num'));
    assert.ok(at('s.2.num') > at('s.1'));
  });

  test('trace（to: s.2）: 区画に波紋、番号の丸が今ここ', () => {
    const s = stepOf({ do: 'trace', on: 's', to: 's.2' });
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 's.area.3'));
    assert.equal(s.set['s.2.num'], 'active');
    assertFigureError(() => stepOf({ do: 'trace', on: 's', to: 's.5' }), [SCENE_FILE, '図 s', 'trace の to']);
  });
});
