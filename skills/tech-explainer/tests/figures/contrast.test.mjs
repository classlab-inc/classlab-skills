// 型 contrast（2 つの流れの対比）のテスト: 左右 2 枚の面に、上から下へ箱を下向きの矢印でつなぐ縦の流れ。面のあいだに右向きの矢印。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertTracedEdges, assertLinesClear } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const LEFT = { label: 'キャッシュなし', steps: ['質問が来る', { label: '毎回 DB に聞く', style: 'dashed' }, { label: '3 秒待つ', style: 'warn' }] };
const RIGHT = { label: 'キャッシュあり', steps: ['質問が来る', 'キャッシュを見る', { label: 'すぐ返す', style: 'sol' }], note: '3.0 秒 → 0.2 秒' };
const FIG = { id: 'c', type: 'contrast', left: LEFT, right: RIGHT };
const run = (extra, sceneExtra) => expandOne(META, { ...FIG, ...extra }, sceneExtra);
const frames = out => out.nodes.filter(n => n.kind === 'frame');
const boxes = out => out.nodes.filter(n => n.kind !== 'frame');
const inside = (f, n) => n.x >= f.x && n.y >= f.y && n.x + n.w <= f.x + f.w && n.y + n.h <= f.y + f.h;

describe('contrast: 並べ方', () => {
  test('名前が決まる（面 left・right、札 left.tag、段 left.1〜n、下の字 right.note、線 left.1-2・left-right）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      'c.left', 'c.left.1', 'c.left.2', 'c.left.3', 'c.left.tag', 'c.right', 'c.right.1', 'c.right.2', 'c.right.3', 'c.right.note', 'c.right.tag',
    ]);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['c.left-right', 'c.left.1-2', 'c.left.2-3', 'c.right.1-2', 'c.right.2-3']);
  });

  test('既定の置き場所と、決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 270, 1300, 600];
    assertInArea(run({ area }).nodes, area, DEPTH);
  });

  test('箱どうしが重ならない（面の中の箱も 24px 以上）。箱は面の中に、面の内側の線から 24px 以上', () => {
    const out = run({});
    assertNoOverlap(boxes(out), GAP, DEPTH);
    const F = byId(frames(out));
    boxes(out).forEach(n => {
      const f = F[n.id.startsWith('c.left') ? 'c.left' : 'c.right'];
      assert.ok(inside(f, { ...n, w: n.w + DEPTH, h: n.h + DEPTH }), `${n.id} が面 ${f.id} の中にない`);
      assert.ok(n.x - f.x >= GAP && f.x + f.w - (n.x + n.w + DEPTH) >= GAP, `${n.id} が面の内側の線に近い`);
    });
  });

  test('左右の面は同じ大きさで並び、段の高さが左右でそろう。段は上から順、札は面の上の真ん中', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['c.left'].w, n['c.right'].w);
    assert.equal(n['c.left'].y, n['c.right'].y);
    assert.ok(n['c.right'].x > n['c.left'].x + n['c.left'].w);
    for (let i = 1; i <= 3; i++) {
      assert.equal(n[`c.left.${i}`].y, n[`c.right.${i}`].y, `段 ${i} の高さがそろわない`);
      if (i > 1) assert.ok(n[`c.left.${i}`].y > n[`c.left.${i - 1}`].y + n[`c.left.${i - 1}`].h);
    }
    ['left', 'right'].forEach(s => {
      const t = n[`c.${s}.tag`], f = n[`c.${s}`];
      assert.ok(Math.abs(t.x + t.w / 2 - (f.x + f.w / 2)) < 1, `${s} の札が真ん中にない`);
      assert.ok(t.y + t.h < n[`c.${s}.1`].y);
    });
    assert.ok(n['c.right.note'].y > n['c.right.3'].y + n['c.right.3'].h, '下の字が最後の段の下にない');
  });

  test('段の見た目（style）: dashed は点線の枠（idle）、warn は警告の塗り、sol は強調の塗り、札は左が灰・右が強調の塗り', () => {
    const n = byId(run({}).nodes);
    assert.equal(n['c.left.2'].state, 'idle');
    assert.equal(n['c.left.3'].fill, 'warn');
    assert.equal(n['c.right.3'].fill, 'accent');
    assert.equal(n['c.left.1'].fill, undefined);
    assert.equal(n['c.left.tag'].fill, 'gray');
    assert.equal(n['c.right.tag'].fill, 'accent');
    assert.equal(n['c.left'].tone, 'gray');
    assert.equal(n['c.right.note'].font, 'mono');
  });

  test('段は下向きの矢印でつなぎ、面のあいだは右向きの矢印。線が箱と札を横切らない', () => {
    const out = run({}), e = byId(out.edges);
    assert.deepEqual([e['c.left.1-2'].from, e['c.left.1-2'].to, e['c.left.1-2'].fromSide, e['c.left.1-2'].toSide], ['c.left.1', 'c.left.2', 'b', 't']);
    assert.deepEqual([e['c.left-right'].from, e['c.left-right'].to, e['c.left-right'].fromSide, e['c.left-right'].toSide], ['c.left', 'c.right', 'r', 'l']);
    assertLinesClear(E, out, { skip: n => n.kind === 'frame' });
  });

  test('箱は字より大きい（build の「箱が小さいかもしれない」が出ない）', () => {
    run({}).nodes.filter(n => n.kind === 'box').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });

  test('段の数が左右で違ってよい（4 段と 2 段）。edit・omit が効く', () => {
    const five = { label: '同期', steps: ['頼む', '待つ', '待つ', '受け取る'] };
    const out = run({ left: five, right: { label: '非同期', steps: ['頼む', '別のことをする'] } });
    assertNoOverlap(boxes(out), GAP, DEPTH);
    assertInArea(out.nodes, META.FIGURE_AREA, DEPTH);
    const o2 = run({ edit: { 'c.left.1': { sub: '直した' } }, omit: ['c.right.note'] });
    assert.equal(byId(o2.nodes)['c.left.1'].sub, '直した');
    assert.equal(byId(o2.nodes)['c.right.note'], undefined);
  });
});

describe('contrast: データの間違い', () => {
  test('left・right・label・steps が無い', () => {
    assertFigureError(() => run({ left: undefined }), [SCENE_FILE, '図 c', 'left']);
    assertFigureError(() => run({ right: { steps: ['a', 'b'] } }), [SCENE_FILE, '図 c', 'right', 'label']);
    assertFigureError(() => run({ left: { label: 'x' } }), [SCENE_FILE, '図 c', 'left', 'steps']);
  });
  test('段は 2〜4 個（ステージの高さに入る数）', () => {
    assertFigureError(() => run({ left: { label: 'x', steps: ['a'] } }), [SCENE_FILE, '図 c', 'left.steps', '2']);
    assertFigureError(() => run({ left: { label: 'x', steps: ['a', 'b', 'c', 'd', 'e'] } }), [SCENE_FILE, '図 c', 'left.steps は 4 個まで', '5 個']);
  });
  test('知らない style・知らない項目・空の段', () => {
    assertFigureError(() => run({ left: { label: 'x', steps: ['a', { label: 'b', style: 'red' }] } }), [SCENE_FILE, '図 c', 'left.steps[1]', 'style', 'red']);
    // 辞書 STYLE を普通のオブジェクトで引いていたので、元（prototype）の名前 constructor・toString が通った（2026-12-10 のレビュー）
    for (const v of ['constructor', 'toString', '__proto__']) {
      assertFigureError(() => run({ left: { label: 'x', steps: ['a', { label: 'b', style: v }] } }), [SCENE_FILE, '図 c', 'left.steps[1]', 'style', `「${v}」`]);
    }
    assertFigureError(() => run({ left: { label: 'x', steps: ['a', 'b'], foo: 1 } }), [SCENE_FILE, '図 c', 'left', '知らない項目', 'foo']);
    assertFigureError(() => run({ left: { label: 'x', steps: ['a', ''] } }), [SCENE_FILE, '図 c', 'left.steps[1]']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 500, 600] }), [SCENE_FILE, '図 c', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 300] }), [SCENE_FILE, '図 c', '置き場所に入らない', '高さ']);
  });
});

describe('contrast: 決まった動き', () => {
  const stepOf = (m, extra) => run(extra || {}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 面と札 → 左右を同時に 1 段ずつ（矢印が伸びて段が出る）→ 面のあいだの矢印 → 下の字', () => {
    const s = stepOf({ do: 'reveal', on: 'c', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('c.left'), 0.2);
    assert.equal(at('c.left.tag'), at('c.right.tag'));
    for (let i = 1; i <= 3; i++) assert.equal(at(`c.left.${i}`), at(`c.right.${i}`), `段 ${i} が左右同時でない`);
    assert.ok(at('c.left.1-2') < at('c.left.2'));
    assert.ok(at('c.left.2') > at('c.left.1'));
    assert.ok(at('c.left-right') > at('c.left.3'));
    assert.ok(at('c.right.note') >= at('c.left-right'));
    assert.equal(s.set['c.left.1-2'], 'plain');
  });

  test('trace: 左右を同時に 1 段ずつ。通った段は done、最後の段は warn なら problem・ほかは active。dashed は点線のまま', () => {
    const s = stepOf({ do: 'trace', on: 'c' });
    assert.equal(s.set['c.left.1'], 'done');
    assert.equal(s.set['c.left.2'], undefined, 'dashed の段の状態を変えた');
    assert.equal(s.set['c.left.3'], 'problem');
    assert.equal(s.set['c.right.2'], 'done');
    assert.equal(s.set['c.right.3'], 'active');
    assert.equal(s.delay['c.left.3'], s.delay['c.right.3']);
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 'c.right.3'));
    assertTracedEdges(s, ['c.left.1-2', 'c.left.2-3', 'c.right.1-2', 'c.right.2-3'], { packet: false });
  });

  test('trace（side: right）: 右だけ。知らない side はエラー', () => {
    const s = stepOf({ do: 'trace', on: 'c', side: 'right' });
    assert.ok(Object.keys(s.set).every(k => !k.startsWith('c.left')), Object.keys(s.set).join(','));
    assertFigureError(() => stepOf({ do: 'trace', on: 'c', side: 'up' }), [SCENE_FILE, '図 c', 'side']);
  });

  test('build と同じ検証の通る部品だけになる', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...FIG }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'c' }] }, { caption: '二', motion: [{ do: 'trace', on: 'c' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
  });
});
