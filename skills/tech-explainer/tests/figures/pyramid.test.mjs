// 型 pyramid（ピラミッド・レイヤー）のテスト: 上が狭い台形を真ん中にそろえて積み、各段の右に点線でつないだ説明。
// 元の tech（ギャラリー 20）: 上の段ほど濃い色・下の段ほど淡い色、ピラミッドは左寄せ、説明は右に左揃えで縦にそろう。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertLinesClear } from '../helpers/figures.mjs';

const E = engine();
const { META, EP } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const LEVELS = [
  { label: 'E2E', desc: '少なく・本番に近い' },
  { label: '結合', desc: 'DB や API とつなぐ' },
  { label: '単体', desc: '多く・速く回す' },
];
const PYR = { id: 'p', type: 'pyramid', levels: LEVELS };
const run = (extra, sceneExtra) => expandOne(META, { ...PYR, ...extra }, sceneExtra);
const bands = out => out.nodes.filter(n => /^p\.\d+$/.test(n.id));
// 水色の系統の濃淡（淡い → 濃い）と、テーマの色の明るさ（相対輝度の重み）
const LADDER = ['white', 'accentTint', 'accent', 'accentDeep', 'ink'];
const lum = f => { const [r, g, b] = EP.lib.rgbOf(EP.lib.tintColor(f)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

describe('pyramid: 並べ方', () => {
  test('名前が決まる（段 1〜n〈上から〉・説明 n.desc、線 n-desc）', () => {
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['p.1', 'p.1.desc', 'p.2', 'p.2.desc', 'p.3', 'p.3.desc']);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['p.1-desc', 'p.2-desc', 'p.3-desc']);
  });

  test('既定と決めた置き場所に収まる（厚みを含む）／重ならない／線が箱を横切らない', () => {
    assertInArea(run({}).nodes, META.FIGURE_AREA, DEPTH);
    const area = [100, 280, 1400, 560];
    assertInArea(run({ area }).nodes, area, DEPTH);
    assertNoOverlap(run({}).nodes, GAP, DEPTH);
    assertLinesClear(E, run({}));
    const five = Array.from({ length: 5 }, (_, i) => ({ label: `段 ${i + 1}`, desc: `説明 ${i + 1}` }));
    assertNoOverlap(run({ levels: five }).nodes, GAP, DEPTH);
    assertLinesClear(E, run({ levels: five }));
  });

  test('上が狭い台形を、上から狭い順に真ん中へそろえて積む。斜めの辺は 1 本の線にそろう', () => {
    const ns = bands(run({}));
    ns.forEach(n => assert.equal(n.shape, 'trapezoid'));
    const cx = ns.map(n => n.x + n.w / 2);
    cx.forEach(c => assert.ok(Math.abs(c - cx[0]) <= 1));
    const slope = EP.lib.trapSlant(ns[0].h) / ns[0].h;
    for (let i = 1; i < ns.length; i++) {
      assert.ok(ns[i].w > ns[i - 1].w && ns[i].y > ns[i - 1].y);
      const expect = ns[i - 1].x - slope * (ns[i].y - ns[i - 1].y);
      assert.ok(Math.abs(ns[i].x - expect) <= 1, `段 ${i + 1} の左の端 ${ns[i].x} / 斜めの線の上 ${expect.toFixed(1)}`);
    }
  });

  test('塗り: 上の段ほど濃い（いちばん上は ink）、いちばん下は淡い', () => {
    const fills = bands(run({})).map(n => n.fill);
    assert.deepEqual(fills, ['ink', 'accent', 'accentTint']);
  });

  // 元の絵（ギャラリー 20）は濃い紺から淡い水色へ同じ系統で淡くなる。灰（muted）を挟むと、使われていない段（idle・dim）と同じ見た目になる
  test('塗り: 段の数 2〜5 のどれも、水色の系統の濃淡だけで上から下へ単調に淡くなる（灰を挟まない）', () => {
    for (let k = 2; k <= 5; k++) {
      const levels = Array.from({ length: k }, (_, i) => ({ label: `段 ${i + 1}` }));
      const fills = bands(run({ levels })).map(n => n.fill);
      fills.forEach(f => assert.ok(LADDER.includes(f), `${k} 段: 水色の系統でない塗り ${f}`));
      for (let i = 1; i < k; i++) {
        assert.ok(LADDER.indexOf(fills[i]) < LADDER.indexOf(fills[i - 1]), `${k} 段: ${fills.join(',')} が濃さの順でない`);
        assert.ok(lum(fills[i]) > lum(fills[i - 1]), `${k} 段: 段 ${i + 1}（${fills[i]}）が上の段より暗い`);
      }
    }
  });

  test('説明は右に左揃えで、段と同じ高さ。点線でつなぐ（矢印なし・細い・強調の色）', () => {
    const out = run({}), n = byId(out.nodes), e = byId(out.edges);
    const right = Math.max(...bands(out).map(b => b.x + b.w));
    [1, 2, 3].forEach(i => {
      const d = n[`p.${i}.desc`], b = n[`p.${i}`];
      assert.equal(d.kind, 'text');
      assert.equal(d.align, 'left');
      assert.ok(d.x > right, '説明がピラミッドの右にない');
      assert.equal(d.x, n['p.1.desc'].x);
      assert.ok(Math.abs(d.y + d.h / 2 - (b.y + b.h / 2)) <= 1);
      const l = e[`p.${i}-desc`];
      assert.deepEqual([l.from, l.to, l.arrow, l.dotted, l.weight, l.tone], [`p.${i}`, `p.${i}.desc`, 'none', true, 'thin', 'accent']);
    });
  });

  test('desc の無い段は説明と線を作らない', () => {
    const out = run({ levels: [{ label: 'A' }, { label: 'B', desc: 'b' }] });
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['p.1', 'p.2', 'p.2.desc']);
    assert.deepEqual(out.edges.map(e => e.id), ['p.2-desc']);
  });

  test('段の字は狭い辺の内側に収まる', () => {
    bands(run({})).forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    });
  });
});

describe('pyramid: データの間違い', () => {
  test('段が多すぎる・少なすぎる・label が無い・desc が文字でない', () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ label: `段 ${i + 1}` }));
    assertFigureError(() => run({ levels: six }), [SCENE_FILE, '図 p', 'levels は 5 個まで', '6 個']);
    assertFigureError(() => run({ levels: [{ label: 'A' }] }), [SCENE_FILE, '図 p', 'levels', '2']);
    assertFigureError(() => run({ levels: [{ desc: 'x' }, { label: 'B' }] }), [SCENE_FILE, '図 p', 'levels[0]', 'label']);
    assertFigureError(() => run({ levels: [{ label: 'A', desc: 3 }, { label: 'B' }] }), [SCENE_FILE, '図 p', 'levels[0].desc', '文字']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 280, 600, 560] }), [SCENE_FILE, '図 p', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 280, 1600, 200] }), [SCENE_FILE, '図 p', '置き場所に入らない', '高さ']);
  });
});

describe('pyramid: 決まった動き', () => {
  const stepOf = m => run({}, { steps: [{ caption: '一', motion: [m] }] }).steps[0];

  test('reveal: 下の段から積み上がる → 点線が伸びて説明が出る', () => {
    const s = stepOf({ do: 'reveal', on: 'p', at: 0.2 });
    const at = id => s.motion.find(m => m.on === id && m.do !== 'ripple').at;
    assert.equal(at('p.3'), 0.2);
    assert.ok(at('p.2') > at('p.3') && at('p.1') > at('p.2'));
    [1, 2, 3].forEach(i => {
      assert.ok(at(`p.${i}-desc`) > at('p.1'), '説明の線が段を積み終わる前に伸びる');
      assert.ok(at(`p.${i}.desc`) > at(`p.${i}-desc`));
    });
    assert.equal(s.set['p.1-desc'], 'plain');
  });

  test('trace（to: p.1）: 下の段から登り、通った段は済み、着いた段は今ここ', () => {
    const s = stepOf({ do: 'trace', on: 'p', to: 'p.1' });
    assert.equal(s.set['p.3'], 'done');
    assert.equal(s.set['p.2'], 'done');
    assert.equal(s.set['p.1'], 'active');
    assert.ok(s.delay['p.1'] > s.delay['p.2'] && s.delay['p.2'] > s.delay['p.3']);
    assert.equal(stepOf({ do: 'trace', on: 'p', to: 'p.2' }).set['p.1'], undefined);
    assertFigureError(() => stepOf({ do: 'trace', on: 'p', to: 'p.7' }), [SCENE_FILE, '図 p', 'trace の to']);
  });
});
