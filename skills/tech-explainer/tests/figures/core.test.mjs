// 図の型の仕組み（engine/figures.js）のテスト。中身の型に依らない約束（名前・edit・omit・area・reveal・trace・エラーの文）を、
// テストの中だけで登録する型「probe」（横 1 列に箱を並べ、隣どうしを線でつなぐ）で確かめる。場所と札のすき間を px で見るテストは
// 図を基準の大きさ（size: 'fixed'）で置き換える（大きくする仕組み size: 'auto' は tests/engine/fig-size*.test.mjs）。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, scene, plain, SCENE_FILE } from '../helpers/engine.mjs';
import { byId, assertFigureError } from '../helpers/figures.mjs';

const PROBE = {
  keys: ['items'],
  traceKeys: ['to'],
  layout(fig, ctx) {
    const items = fig.items || ['a', 'b', 'c'];
    ctx.limit('items', items, 4);
    const nodes = items.map((name, i) => ({
      id: name, kind: 'box', x: ctx.area.x + i * 260, y: ctx.area.y, w: 200, h: 100, label: name.toUpperCase(),
      ...(i === 0 ? { lines: [{ id: `${name}.l1`, text: '行' }] } : {}),
    }));
    const edges = items.slice(1).map((name, i) => ({ id: `${items[i]}-${name}`, from: items[i], to: name }));
    return { nodes, edges };
  },
  reveal(fig, parts) {
    return parts.nodes.map((n, i) => ({
      items: [i ? { do: 'grow', on: parts.edges[i - 1].id, dur: 0.4 } : null, { do: 'pop', on: n.id, at: i ? 0.2 : 0 }].filter(Boolean),
      gap: 0.5,
    }));
  },
  trace(fig, parts, opt, ctx) {
    const to = opt.to ? ctx.local(opt.to) : parts.nodes[parts.nodes.length - 1].id;
    return [
      { items: [{ do: 'ripple', on: parts.nodes[0].id }, { do: 'set', on: parts.nodes[0].id, to: 'done', at: 0.3 }], gap: 0.6 },
      { items: [{ do: 'set', on: to, to: 'active' }] },
    ];
  },
};

function setup() {
  const { META, EP } = engine();
  EP.figures.register('probe', PROBE);
  const run = (fig, extra) => plain(META.expandFigures(scene({ figures: [{ id: 'p', type: 'probe', area: [100, 300, 900, 300], size: 'fixed', ...fig }], ...extra }), SCENE_FILE));
  return { META, EP, run };
}

describe('図の型の仕組み: 名前と置き換え', () => {
  test('figures も reveal・trace も無い場面は、そのまま返す（今の書き方は変わらない）', () => {
    const { META } = setup();
    const raw = scene({ nodes: [{ id: 'a', kind: 'box', x: 100, y: 300, w: 200, h: 100, label: 'A' }] });
    assert.equal(META.expandFigures(raw, SCENE_FILE), raw);
  });

  test('型の箱・線・行の名前は <図の id>.<名前>、線の両端も同じ名前になる', () => {
    const { run } = setup();
    const out = run({});
    assert.deepEqual(out.nodes.map(n => n.id), ['p.a', 'p.b', 'p.c']);
    assert.deepEqual(out.edges.map(e => [e.id, e.from, e.to]), [['p.a-b', 'p.a', 'p.b'], ['p.b-c', 'p.b', 'p.c']]);
    assert.equal(out.nodes[0].lines[0].id, 'p.a.l1');
  });

  test('型の箱は自分の箱より前に並び、自分の線から型の名前を指せる。normalizeScene も置き換える', () => {
    const { META, EP } = setup();
    const raw = scene({
      figures: [{ id: 'p', type: 'probe', area: [100, 300, 900, 300] }],
      nodes: [{ id: 'mine', kind: 'box', x: 1300, y: 300, w: 300, h: 100, label: '自分の箱' }],
      edges: [{ id: 'toMine', from: 'p.c', to: 'mine' }],
    });
    const out = plain(META.expandFigures(raw, SCENE_FILE));
    assert.deepEqual(out.nodes.map(n => n.id), ['p.a', 'p.b', 'p.c', 'mine']);
    assert.ok(out.edges.some(e => e.id === 'toMine' && e.from === 'p.c'));
    const sc = META.normalizeScene(raw, SCENE_FILE);
    assert.ok(sc.nodes.some(n => n.id === 'p.b'));
    assert.equal(typeof EP.figures.expand, 'function');
  });

  test('型の箱と線は、既定で普通の見た目（state: plain）。edit で変えられる', () => {
    const { run } = setup();
    const out = run({ edit: { 'p.b': { state: 'idle' } } });
    const n = byId(out.nodes), e = byId(out.edges);
    assert.equal(n['p.a'].state, 'plain');
    assert.equal(n['p.b'].state, 'idle');
    assert.equal(e['p.a-b'].state, 'plain');
  });

  test('edit: 1 つだけ字・大きさ・場所を直す（dx・dy は場所のずらし）', () => {
    const { run } = setup();
    const out = run({ edit: { 'p.b': { label: 'B2', sub: '直した', dy: 20, dx: -10 }, 'p.a-b': { label: '札' } } });
    const n = byId(out.nodes), e = byId(out.edges);
    assert.equal(n['p.b'].label, 'B2');
    assert.equal(n['p.b'].sub, '直した');
    assert.equal(n['p.b'].y, 320);
    assert.equal(n['p.b'].x, 350);
    assert.equal(n['p.b'].dx, undefined);
    assert.equal(e['p.a-b'].label, '札');
  });

  test('omit: 箱を消すと、その箱につながる線も消える', () => {
    const { run } = setup();
    const out = run({ omit: ['p.b'] });
    assert.deepEqual(out.nodes.map(n => n.id), ['p.a', 'p.c']);
    assert.deepEqual(out.edges.map(e => e.id), []);
  });

  test('置き換えは時刻だけで決まり、元の場面を書き換えない', () => {
    const { META, EP } = setup();
    const raw = scene({ figures: [{ id: 'p', type: 'probe', area: [100, 300, 900, 300], edit: { 'p.a': { dy: 5 } } }],
      steps: [{ caption: '一' }, { caption: '二', motion: [{ do: 'reveal', on: 'p', at: 0.5 }] }] });
    const before = JSON.stringify(raw);
    const a = JSON.stringify(META.expandFigures(raw, SCENE_FILE));
    const b = JSON.stringify(META.expandFigures(raw, SCENE_FILE));
    assert.equal(a, b);
    assert.equal(JSON.stringify(raw), before);
    assert.ok(EP.figures.types().includes('probe'));
  });
});

describe('図の型の仕組み: 線の札の見張り（どの型にも効く）', () => {
  // 2 本の線が X の形に交わる型（左の 2 つの箱と右の 2 つの箱を、たすきにつなぐ）
  const CROSS = {
    keys: ['labels', 'apart'],
    layout(fig, ctx) {
      const { x, y } = ctx.area, gap = fig.apart || 120;
      const b = (id, dx, dy) => ({ id, kind: 'box', x: x + dx, y: y + dy, w: 200, h: 100, label: id.toUpperCase() });
      const nodes = [b('a', 0, 0), b('c', 0, gap + 100), b('d', 600, 0), b('e', 600, gap + 100)];
      const [l1, l2] = fig.labels || ['書く', '読む'];
      return { nodes, edges: [{ id: 'a-e', from: 'a', to: 'e', fromSide: 'r', toSide: 'l', ...(l1 ? { label: l1 } : {}) },
        { id: 'c-d', from: 'c', to: 'd', fromSide: 'r', toSide: 'l', ...(l2 ? { label: l2 } : {}) }] };
    },
  };
  const go = fig => {
    const { META, EP } = setup();
    EP.figures.register('cross', CROSS);
    return plain(META.expandFigures(scene({ figures: [{ id: 'x', type: 'cross', area: [100, 300, 900, 400], size: 'fixed', ...fig }] }), SCENE_FILE));
  };

  test('2 本の線が交わって札が重なると、場面のファイル名・図の id・2 つの札の字を含むエラーで止まる（check の前に build で）', () => {
    assertFigureError(() => go({}), [SCENE_FILE, '図 x（cross）', '線 x.a-e', '線 x.c-d', '札「書く」', '札「読む」']);
  });

  test('札が片方だけなら、もう 1 本の線がその札を横切るエラーになる', () => {
    assertFigureError(() => go({ labels: ['書く', null] }), [SCENE_FILE, '図 x', '線 x.c-d が線 x.a-e の札「書く」を横切る']);
  });

  test('札の無い線どうしが交わるだけなら止めない', () => {
    go({ labels: [null, null] });
  });
});

describe('図の型の仕組み: 決まった動き（reveal・trace）', () => {
  test('reveal は pop・grow を時刻つきで並べたものになり、伸ばす線は最初は出さず普通の見た目で伸びる', () => {
    const { run } = setup();
    const out = run({}, { steps: [{ caption: '一' }, { caption: '二', motion: [{ do: 'ripple', on: 'p.a' }, { do: 'reveal', on: 'p', at: 1 }] }] });
    const m = out.steps[1].motion;
    assert.deepEqual(m.map(x => [x.do, x.on, x.at]), [
      ['ripple', 'p.a', undefined], ['pop', 'p.a', 1], ['grow', 'p.a-b', 1.5], ['pop', 'p.b', 1.7], ['grow', 'p.b-c', 2], ['pop', 'p.c', 2.2],
    ]);
    assert.deepEqual(out.steps[1].set, { 'p.a-b': 'plain', 'p.b-c': 'plain' });
    assert.equal(byId(out.edges)['p.a-b'].hidden, true);
    assert.equal(out.steps[0].motion, undefined);
  });

  test('reveal の only: 書いた箱と、その箱へ入る線だけを、詰めた時刻で出す', () => {
    const { run } = setup();
    const out = run({}, { steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'p', at: 0.2, only: ['p.a', 'p.b'] }] }] });
    assert.deepEqual(out.steps[0].motion.map(x => [x.do, x.on, x.at]), [['pop', 'p.a', 0.2], ['grow', 'p.a-b', 0.7], ['pop', 'p.b', 0.9]]);
    const later = run({}, { steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'p', only: ['p.a'] }] }, { caption: '二', motion: [{ do: 'reveal', on: 'p', at: 0.2, only: ['p.b'] }] }] });
    assert.deepEqual(later.steps[1].motion.map(x => [x.do, x.on, x.at]), [['grow', 'p.a-b', 0.2], ['pop', 'p.b', 0.4]], '前のステップで出た箱からの線が伸びない');
  });

  test('reveal の only: 線のもう一方の箱がまだ出ていない（その reveal が出す箱で、前にも今も出さない）なら、その線は出さない。線の名前を書けば出す', () => {
    const { run } = setup();
    const out = run({}, { steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'p', at: 0.2, only: ['p.b'] }] }] });
    assert.deepEqual(out.steps[0].motion.map(x => [x.do, x.on]), [['pop', 'p.b']], '出ていない箱 p.a から線が伸びる');
    const named = run({}, { steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'p', only: ['p.a', 'p.c'] }] }, { caption: '二', motion: [{ do: 'reveal', on: 'p', only: ['p.b', 'p.b-c'] }] }] });
    assert.deepEqual(named.steps[0].motion.map(x => [x.do, x.on]), [['pop', 'p.a'], ['pop', 'p.c']], 'p.b が出ていないのに p.b-c が伸びる');
    assert.deepEqual(named.steps[1].motion.map(x => [x.do, x.on]), [['grow', 'p.a-b'], ['pop', 'p.b'], ['grow', 'p.b-c']]);
  });

  test('ステップの set・delay は自分で書いたものが勝つ', () => {
    const { run } = setup();
    const out = run({}, { steps: [{ caption: '一', set: { 'p.a-b': 'active' }, motion: [{ do: 'reveal', on: 'p' }] }] });
    assert.equal(out.steps[0].set['p.a-b'], 'active');
    assert.equal(out.steps[0].set['p.b-c'], 'plain');
  });

  test('trace の { do: set } は、そのステップの set と delay（切り替えの時刻）になる', () => {
    const { run } = setup();
    const out = run({}, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'p', at: 0.5, to: 'p.b' }] }] });
    const s = out.steps[0];
    assert.deepEqual(s.motion.map(x => [x.do, x.on, x.at]), [['ripple', 'p.a', 0.5]]);
    assert.deepEqual(s.set, { 'p.a': 'done', 'p.b': 'active' });
    assert.deepEqual(s.delay, { 'p.a': 0.8, 'p.b': 1.1 });
  });

  test('trace の grow は線を隠さない（最初から出ている線が、同じ拍の set の状態で光って伸びる）', () => {
    const { META, EP } = setup();
    EP.figures.register('probe-glow', { ...PROBE, trace: () => [{ items: [
      { do: 'packet', on: 'a-b', dur: 0.9 }, { do: 'grow', on: 'a-b', dur: 0.9 }, { do: 'set', on: 'a-b', to: 'active' },
    ] }] });
    const out = plain(META.expandFigures(scene({ figures: [{ id: 'p', type: 'probe-glow', area: [100, 300, 900, 300], size: 'fixed' }],
      steps: [{ caption: '一', motion: [{ do: 'trace', on: 'p', at: 0.4 }] }] }), SCENE_FILE));
    assert.equal(byId(out.edges)['p.a-b'].hidden, undefined, 'trace で伸ばす線が最初から隠れる');
    assert.equal(out.steps[0].set['p.a-b'], 'active');
    assert.deepEqual(out.steps[0].motion.filter(m => m.on === 'p.a-b').map(m => [m.do, m.at]), [['packet', 0.4], ['grow', 0.4]]);
  });

  test('omit した箱・線への動きは出さない', () => {
    const { run } = setup();
    const out = run({ omit: ['p.b'] }, { steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'p' }] }] });
    assert.ok(out.steps[0].motion.every(x => !['p.b', 'p.a-b', 'p.b-c'].includes(x.on)));
  });

  test('build の検証を通る（normalizeScene のあとの場面の motion は普通の部品だけ）', () => {
    const { META } = setup();
    const raw = scene({ figures: [{ id: 'p', type: 'probe', area: [100, 300, 900, 300] }],
      steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'p' }] }, { caption: '二', motion: [{ do: 'trace', on: 'p' }] }] });
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(s => s.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do), m.do)));
  });
});

describe('図の型の仕組み: データの間違いは、場面のファイル名と図の id を含むエラー', () => {
  test('知らない型', () => {
    const { META } = setup();
    assertFigureError(() => META.expandFigures(scene({ figures: [{ id: 'x', type: 'nothing' }] }), SCENE_FILE),
      [SCENE_FILE, '図 x', 'nothing', 'probe']);
  });
  test('知らない項目', () => {
    const { run } = setup();
    assertFigureError(() => run({ colour: 1 }), [SCENE_FILE, '図 p', 'colour']);
  });
  test('area が [x, y, 幅, 高さ] でない・ステージの外', () => {
    const { run } = setup();
    assertFigureError(() => run({ area: [100, 300] }), [SCENE_FILE, '図 p', 'area']);
    assertFigureError(() => run({ area: [100, 300, 1900, 300] }), [SCENE_FILE, '図 p', 'area', 'ステージ']);
  });
  test('数が多すぎる（型が ctx.limit で決めた上限）', () => {
    const { run } = setup();
    assertFigureError(() => run({ items: ['a', 'b', 'c', 'd', 'e'] }), [SCENE_FILE, '図 p', 'items は 4 個まで', '5 個']);
  });
  test('edit・omit の名前が無い', () => {
    const { run } = setup();
    assertFigureError(() => run({ edit: { 'p.z': { label: 'Z' } } }), [SCENE_FILE, '図 p', 'edit', 'p.z']);
    assertFigureError(() => run({ omit: ['p.z'] }), [SCENE_FILE, '図 p', 'omit', 'p.z']);
  });
  test('図の id が重なる・id が無い', () => {
    const { META } = setup();
    const f = { id: 'p', type: 'probe', area: [100, 300, 900, 300] };
    assertFigureError(() => META.expandFigures(scene({ figures: [f, { ...f }] }), SCENE_FILE), [SCENE_FILE, '図 p', '重なる']);
    assertFigureError(() => META.expandFigures(scene({ figures: [{ type: 'probe' }] }), SCENE_FILE), [SCENE_FILE, 'id']);
  });
  test('reveal・trace の on に図が無い・知らない項目', () => {
    const { run } = setup();
    assertFigureError(() => run({}, { steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'q' }] }] }), [SCENE_FILE, 'ステップ 1', 'reveal', 'q']);
    assertFigureError(() => run({}, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'p', speed: 2 }] }] }), [SCENE_FILE, 'ステップ 1', 'speed']);
  });
  test('reveal・trace のエラーにも図の id が入る', () => {
    const { run } = setup();
    assertFigureError(() => run({}, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 'p', at: -1 }] }] }), [SCENE_FILE, 'ステップ 1', '図 p（probe）', 'at']);
  });
  test('型の中の想定外のエラー（TypeError など）も、ファイル名と図の id を付けて止める', () => {
    const { META, EP } = setup();
    EP.figures.register('boom', { layout() { return null.x; }, reveal() { return undefined.y; } });
    assertFigureError(() => META.expandFigures(scene({ figures: [{ id: 'b', type: 'boom' }] }), SCENE_FILE), [SCENE_FILE, '図 b（boom）', 'layout']);
  });
  test('id・type に constructor と書いても、取り違えずにエラーになる', () => {
    const { META } = setup();
    assertFigureError(() => META.expandFigures(scene({ figures: [{ id: 'constructor', type: 'constructor' }] }), SCENE_FILE), [SCENE_FILE, 'constructor', 'という型は無い']);
    assertFigureError(() => META.expandFigures(scene({ figures: [{ id: 'p', type: 'probe', area: [100, 300, 900, 300] }],
      steps: [{ caption: '一', motion: [{ do: 'reveal', on: 'constructor' }] }] }), SCENE_FILE), [SCENE_FILE, 'constructor', '図が無い']);
  });
  test('edit で箱の lines ごとは直せない（行は行の名前で直す）', () => {
    const { run } = setup();
    assertFigureError(() => run({ edit: { 'p.a': { lines: [] } } }), [SCENE_FILE, '図 p', 'lines']);
    assert.equal(run({ edit: { 'p.a.l1': { text: '直した行' } } }).nodes[0].lines[0].text, '直した行');
  });
  test('エラーの 1 件ずつが場面のファイル名で始まる（build が 1 行ずつ出す）', () => {
    const { run } = setup();
    const e = assertFigureError(() => run({ colour: 1, edit: { 'p.z': {} } }), [SCENE_FILE]);
    e.errors.forEach(x => assert.ok(x.startsWith(`${SCENE_FILE}: `), x));
  });
});

// ctx.fitPacket は、edit・omit のあとの最後の並べ方で確かめる（edit の dx で箱を離せば通り、寄せれば止まる。omit した線は確かめない）
describe('図の型の仕組み: trace の札の見張り（ctx.fitPacket）は edit・omit のあとの場所で見る', () => {
  const FIT = {
    keys: ['gapX'],
    layout(fig, ctx) {
      const g = fig.gapX == null ? 200 : fig.gapX;
      return {
        nodes: [{ id: 'a', kind: 'box', x: ctx.area.x, y: ctx.area.y, w: 200, h: 100, label: 'A' },
          { id: 'b', kind: 'box', x: ctx.area.x + 200 + g, y: ctx.area.y, w: 200, h: 100, label: 'B' }],
        edges: [{ id: 'a-b', from: 'a', to: 'b' }],
      };
    },
    trace(fig, parts, opt, ctx) {
      ctx.fitPacket(parts, ['a-b'], { icon: 'arrow' });
      return [{ items: [{ do: 'set', on: 'b', to: 'active' }] }];
    },
  };
  const fitRun = fig => {
    const { META, EP } = engine();
    EP.figures.register('probe-fit', FIT);
    return () => plain(META.expandFigures(scene({ figures: [{ id: 'p', type: 'probe-fit', area: [100, 300, 1200, 300], size: 'fixed', ...fig }],
      steps: [{ caption: '一', motion: [{ do: 'trace', on: 'p' }] }] }), SCENE_FILE));
  };

  test('線が短いと止まる。edit の dx で箱を離すと通る（型の中の並べ方ではなく、最後の場所で見る）', () => {
    assertFigureError(fitRun({ gapX: 60 }), [SCENE_FILE, '図 p', '線 a-b に収まらない']);
    fitRun({ gapX: 60, edit: { 'p.b': { dx: 200 } } })();
  });

  test('edit の dx で箱を寄せると、アイコンの札でも止まる', () => {
    fitRun({})();
    assertFigureError(fitRun({ edit: { 'p.b': { dx: -180 } } }), [SCENE_FILE, '図 p', '線 a-b に収まらない']);
  });

  test('omit で消した線は確かめない', () => {
    fitRun({ gapX: 60, omit: ['p.a-b'] })();
  });
});

// 一部だけ出したあとに全部を出す reveal は、出ている箱を pop し直さず、伸びた線を伸ばし直さない（不透明度が 1 → 0.09 に落ちてちらつく）
describe('図の型の仕組み: reveal を 2 回に分けても、出ている箱と線は出し直さない', () => {
  test('only で一部を出したあとの、only なしの reveal', () => {
    const { run } = setup();
    const out = run({}, { steps: [
      { caption: '一', motion: [{ do: 'reveal', on: 'p', only: ['p.a', 'p.b'] }] },
      { caption: '二', motion: [{ do: 'reveal', on: 'p' }] },
    ] });
    const second = out.steps[1].motion.map(x => [x.do, x.on]);
    assert.deepEqual(second, [['grow', 'p.b-c'], ['pop', 'p.c']], `2 回目に出し直す: ${JSON.stringify(second)}`);
    assert.equal(out.steps[1].motion[0].at, 0, '詰めた時刻で出ない');
  });

  // reveal で出した箱を自分の set で hide（か pop の out）で消したあと、もう一度 reveal しても「出ている」と見て何も出さなかった（2026-12-10 のレビュー）
  test('reveal で出した箱と線を自分で消したあとの reveal は、消した箱と線を出し直す（消していないものは出し直さない）', () => {
    const { run } = setup();
    const out = run({}, { steps: [
      { caption: '一', motion: [{ do: 'reveal', on: 'p' }] },
      { caption: '二', set: { 'p.c': 'hide', 'p.b-c': 'hide' } },
      { caption: '三', motion: [{ do: 'reveal', on: 'p' }] },
      { caption: '四', motion: [{ do: 'pop', on: 'p.b', out: true }] },
      { caption: '五', motion: [{ do: 'reveal', on: 'p' }] },
    ] });
    const shown = i => out.steps[i].motion.map(x => [x.do, x.on]);
    assert.deepEqual(shown(2), [['grow', 'p.b-c'], ['pop', 'p.c']], `消したあとの reveal: ${JSON.stringify(shown(2))}`);
    assert.deepEqual(shown(4), [['pop', 'p.b']], `pop の out のあとの reveal: ${JSON.stringify(shown(4))}`);
    // 伸ばす線は最初は隠れたまま（消したあとに出し直しても、最初の姿は変わらない）
    assert.equal(byId(out.edges)['p.b-c'].hidden, true);
  });
});

// edit は型の箱・線を 1 つだけ直す道具。線のつなぎ先（from・to）は型が決めるので変えない（自分の edges でつなぐ）。
// 間違いは TypeError（「Cannot read properties of undefined」）ではなく、図の id と名前を含むエラーで止める
describe('図の型の仕組み: edit の間違い', () => {
  const mine = { nodes: [{ id: 'mine', kind: 'box', x: 1300, y: 300, w: 300, h: 100, label: '自分の箱' }] };

  test('線の from・to は変えられない（自分の箱へのつなぎ替え・型に無い名前のどちらも）', () => {
    const { run } = setup();
    assertFigureError(() => run({ edit: { 'p.a-b': { to: 'mine' } } }, mine),
      [SCENE_FILE, '図 p（probe）', 'edit の「p.a-b」', 'from・to は変えられない', '自分の edges']);
    assertFigureError(() => run({ edit: { 'p.a-b': { from: 'p.9' } } }), [SCENE_FILE, '図 p（probe）', 'edit の「p.a-b」', 'from・to は変えられない']);
  });

  test('dx・dy は数（文字や { } を黙って 0 にしない）', () => {
    const { run } = setup();
    assertFigureError(() => run({ edit: { 'p.b': { dx: 'abc' } } }), [SCENE_FILE, '図 p', 'edit の「p.b」', 'dx・dy は数']);
    assertFigureError(() => run({ edit: { 'p.b': { dy: {} } } }), [SCENE_FILE, '図 p', 'edit の「p.b」', 'dx・dy は数']);
    assertFigureError(() => run({ edit: { 'p.b': { dx: '30' } } }), [SCENE_FILE, '図 p', 'edit の「p.b」', 'dx・dy は数']);
  });

  // x・y は dx・dy の後に黙って元の場所で上書きされ、効かなかった（2026-12-10 のレビュー）
  test('箱の x・y は書けない（場所は dx・dy でずらす。黙って無視しない）', () => {
    const { run } = setup();
    assertFigureError(() => run({ edit: { 'p.b': { x: 500 } } }), [SCENE_FILE, '図 p', 'edit の「p.b」', 'x・y', 'dx・dy']);
    assertFigureError(() => run({ edit: { 'p.b': { y: 400, dx: 10 } } }), [SCENE_FILE, '図 p', 'edit の「p.b」', 'x・y', 'dx・dy']);
  });

  // 小数の labelSeg は線の札の見張りの中で TypeError（Cannot read properties of undefined）になっていた（2026-12-10 のレビュー）
  test('線の labelSeg は区間の番号（整数）。小数・文字は、線の札の見張りの前に止める', () => {
    const { run } = setup();
    const via = [[330, 500], [330, 560]]; // 折れ点 2 つ（区間 3 つ）。区間が 1 つの線は番号が 0 に寄るので小数でも落ちなかった
    for (const v of [1.5, '1', NaN]) {
      const e = assertFigureError(() => run({ edit: { 'p.a-b': { label: '読む', labelSeg: v, via } } }), [SCENE_FILE, '図 p', 'edit の「p.a-b」', 'labelSeg', '整数']);
      assert.doesNotMatch(e.message, /Cannot read|undefined/);
    }
    assert.equal(byId(run({ edit: { 'p.a-b': { label: '読む', labelSeg: 1, via } } }).edges)['p.a-b'].labelSeg, 1);
  });

  test('線の via は [[x, y], …]（形が違えば、線を引く前に止める）', () => {
    const { run } = setup();
    assertFigureError(() => run({ edit: { 'p.a-b': { via: 'x' } } }), [SCENE_FILE, '図 p', 'edit の「p.a-b」', 'via']);
    assertFigureError(() => run({ edit: { 'p.a-b': { via: [[400]] } } }), [SCENE_FILE, '図 p', 'edit の「p.a-b」', 'via']);
    assert.deepEqual(run({ edit: { 'p.a-b': { via: [[400, 500]] } } }).edges[0].via, [[400, 500]]);
  });

  test('線の札の見張りの中の想定外のエラー（型の返した線の形が違うなど）も、図の id を付けて止める', () => {
    const { META, EP } = setup();
    EP.figures.register('bad-via', { layout: (fig, ctx) => ({
      nodes: [{ id: 'a', kind: 'box', x: ctx.area.x, y: ctx.area.y, w: 200, h: 100 }, { id: 'b', kind: 'box', x: ctx.area.x + 400, y: ctx.area.y, w: 200, h: 100 }],
      edges: [{ id: 'a-b', from: 'a', to: 'b', via: 5 }] }) });
    assertFigureError(() => META.expandFigures(scene({ figures: [{ id: 'v', type: 'bad-via', area: [100, 300, 900, 300] }] }), SCENE_FILE),
      [SCENE_FILE, '図 v（bad-via）', '線の札の見張りで止まった']);
  });
});

// 線の札の見張りは、同じ時に見える線の札だけを比べる（ステップごとの終わりの姿と最初の姿。check が撮る姿と同じ）。
// 同じ場所の札を、ステップで入れ替えて 1 本ずつ出すのは正しい描き方（build の箱の重なりが注意どまりなのと同じ理由）
describe('図の型の仕組み: 線の札の見張りは、同時に見える線だけを比べる', () => {
  const CROSS = {
    keys: ['labels'],
    layout(fig, ctx) {
      const { x, y } = ctx.area;
      const b = (id, dx, dy) => ({ id, kind: 'box', x: x + dx, y: y + dy, w: 200, h: 100, label: id.toUpperCase() });
      const [l1, l2] = fig.labels || ['書く', '読む'];
      return { nodes: [b('a', 0, 0), b('c', 0, 220), b('d', 600, 0), b('e', 600, 220)],
        edges: [{ id: 'a-e', from: 'a', to: 'e', fromSide: 'r', toSide: 'l', label: l1 }, { id: 'c-d', from: 'c', to: 'd', fromSide: 'r', toSide: 'l', label: l2 }] };
    },
    reveal: (fig, parts) => [{ items: parts.nodes.map(n => ({ do: 'pop', on: n.id })) }, { items: parts.edges.map(e => ({ do: 'grow', on: e.id })) }],
  };
  const go = (fig, extra) => {
    const { META, EP } = setup();
    EP.figures.register('cross', CROSS);
    return plain(META.expandFigures(scene({ figures: [{ id: 'x', type: 'cross', area: [100, 300, 900, 400], size: 'fixed', ...fig }], ...extra }), SCENE_FILE));
  };
  const swap = second => ({ steps: [{ caption: '一' }, { caption: '二', set: second }] });

  test('最初は片方を隠し、ステップ 2 で入れ替える（同じ時に見えるのは 1 本だけ）なら止めない', () => {
    go({ edit: { 'x.c-d': { hidden: true } } }, swap({ 'x.a-e': 'hide', 'x.c-d': 'show' }));
    go({ labels: ['書く', null], edit: { 'x.c-d': { hidden: true } } }, swap({ 'x.a-e': 'hide', 'x.c-d': 'show' }));
  });

  test('隠したままの線の札は比べない', () => {
    go({ edit: { 'x.c-d': { hidden: true } } });
  });

  test('どこかのステップで 2 本とも見えていれば止める（直し方に「同じステップで 2 本とも出さない」も出す）', () => {
    assertFigureError(() => go({ edit: { 'x.c-d': { hidden: true } } }, swap({ 'x.c-d': 'show' })),
      [SCENE_FILE, '図 x（cross）', '札「書く」', '札「読む」', '同じステップで 2 本とも出さない']);
    assertFigureError(() => go({ labels: ['書く', null], edit: { 'x.c-d': { hidden: true } } }, swap({ 'x.c-d': 'show' })),
      [SCENE_FILE, '図 x', '線 x.c-d が線 x.a-e の札「書く」を横切る']);
  });

  test('reveal で 2 本とも伸ばせば、最初は隠れていても止める', () => {
    assertFigureError(() => go({}, { steps: [{ caption: '一' }, { caption: '二', motion: [{ do: 'reveal', on: 'x' }] }] }),
      [SCENE_FILE, '図 x', '札「書く」', '札「読む」']);
  });

  // reveal の grow は set も足すので、set に無い線の grow の決まりは通らない。edit で隠した線を自分で書いた grow で伸ばす形で確かめる
  // （2026-12-09 のレビュー engine-6: この決まりを消してもテストが落ちなかった）
  test('edit で 2 本とも隠し、set を書かずに grow で 2 本とも伸ばせば止める', () => {
    const grow = { steps: [{ caption: '一' }, { caption: '二', motion: [{ do: 'grow', on: 'x.a-e' }, { do: 'grow', on: 'x.c-d' }] }] };
    assertFigureError(() => go({ edit: { 'x.a-e': { hidden: true }, 'x.c-d': { hidden: true } } }, grow),
      [SCENE_FILE, '図 x', '札「書く」', '札「読む」']);
  });
});

// 札どうしが重ならなくても、8px（MARGIN.badge）より近ければ止める（check の「余白が足りない」を先に）
describe('図の型の仕組み: 線の札どうしが近い', () => {
  // 高さ 40 の箱を 2 段に並べ、上の段の線（y＋20）と下の段の線（y＋63）を横に引く。札（高さ 38）のあいだは 5px
  const RAILS = {
    layout(fig, ctx) {
      const { x, y } = ctx.area;
      const b = (id, dx, dy) => ({ id, kind: 'box', x: x + dx, y: y + dy, w: 200, h: 40, label: id.toUpperCase() });
      return { nodes: [b('a', 0, 0), b('b', 600, 0), b('c', 0, 43), b('d', 600, 43)],
        edges: [{ id: 'a-b', from: 'a', to: 'b', fromSide: 'r', toSide: 'l', label: '書く' }, { id: 'c-d', from: 'c', to: 'd', fromSide: 'r', toSide: 'l', label: '読む' }] };
    },
  };
  test('2 本の線の札のあいだが 5px なら「近い（5px。8px 以上空ける）」で止める', () => {
    const { META, EP } = setup();
    EP.figures.register('rails', RAILS);
    assertFigureError(() => META.expandFigures(scene({ figures: [{ id: 'r', type: 'rails', area: [100, 300, 900, 300], size: 'fixed' }] }), SCENE_FILE),
      [SCENE_FILE, '図 r（rails）', '札「書く」', '札「読む」', '近い（5px', '8px']);
  });
});

// 型は omit の前の部品で trace の道を決める。消した線・箱を通って、その先の箱まで光らせない（札が流れないまま先が光る）
describe('図の型の仕組み: trace の道と omit', () => {
  // 隣どうしの線を順にたどる（札が流れ、線が光り、通った箱は done・着いた箱は active）
  const WALK = { ...PROBE, trace: (fig, parts) => [{ items: [{ do: 'ripple', on: parts.nodes[0].id }, { do: 'set', on: parts.nodes[0].id, to: 'done' }] }]
    .concat(parts.edges.map((e, i) => ({ items: [{ do: 'packet', on: e.id, dur: 0.8 }, { do: 'grow', on: e.id, dur: 0.8 }, { do: 'set', on: e.id, to: 'active' },
      { do: 'set', on: e.to, to: i === parts.edges.length - 1 ? 'active' : 'done', at: 0.8 }] }))) };
  const walk = fig => {
    const { META, EP } = setup();
    EP.figures.register('walk', WALK);
    return () => plain(META.expandFigures(scene({ figures: [{ id: 'p', type: 'walk', area: [100, 300, 900, 300], size: 'fixed', ...fig }],
      steps: [{ caption: '一', motion: [{ do: 'trace', on: 'p' }] }] }), SCENE_FILE));
  };

  test('道の途中の線を omit で消してあると止める（その先の箱を札なしで光らせない）', () => {
    assertFigureError(walk({ omit: ['p.b-c'] }), [SCENE_FILE, '図 p（walk）', 'trace', 'p.b-c', 'omit で消してある', 'p.c']);
  });

  test('道の途中の箱を omit で消してあっても止める', () => {
    assertFigureError(walk({ omit: ['p.b'] }), [SCENE_FILE, '図 p（walk）', 'trace', 'p.b', 'omit で消してある', 'p.c']);
  });

  test('道の終わりの箱を消しただけなら、手前までたどる', () => {
    const out = walk({ omit: ['p.c'] })();
    assert.deepEqual(out.steps[0].set, { 'p.a': 'done', 'p.a-b': 'active', 'p.b': 'done' });
  });

  test('omit が無ければ、終わりまでたどる', () => {
    assert.equal(walk({})().steps[0].set['p.c'], 'active');
  });
});
