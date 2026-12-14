// 型 tree（ロジックツリー）のテスト: 左に結論（root。濃紺の塗り）、右へ縦に理由（branches の title）。根拠（note）は理由の箱の右に寄せた薄い字、
// 打ち手（next）は理由の右の 3 列目の箱。元の tech（slidegen の 41.png）の表し方に合わせる。
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, SCENE_FILE } from '../helpers/engine.mjs';
import { expandOne, byId, assertInArea, assertNoOverlap, assertFigureError, assertTracedEdges, assertLinesClear as linesClear } from '../helpers/figures.mjs';

const E = engine();
const { META } = E;
const DEPTH = META.DEPTH.on ? META.DEPTH.size : 0;
const GAP = META.MARGIN.gap;
const BRANCHES = [
  { title: '資料を読んでいない', sub: 'そもそも渡していない', next: { label: 'RAG', sub: '近さで探して渡す' } },
  { title: '並び順が悪い', sub: '近いだけで選んでいる', next: { label: 'rerank', sub: '並べ直す' } },
  { title: 'つながりが見えない', sub: '影響や原因をたどれない', next: { label: 'GraphRAG', sub: 'つながりをたどる' } },
  { title: '1 回で探しきれない', sub: '足りないと気づけない', next: { label: 'Agent RAG', sub: '考えて探し直す' } },
];
// 元の 41.png と同じ形（打ち手の列が無く、根拠を枝の箱の右に書く）
const REASONS = [
  { title: '原因は Sweep の不在だけ', note: '週末は完走した' },
  { title: '毎回起動は遅い', note: '20 件ごとに起動 43 秒' },
  { title: '常駐は高い', note: '1 本 月 10,000 円' },
];
const TREE = { id: 't', type: 'tree', root: '答えが\n外れる', branches: BRANCHES };
const run = (extra, sceneExtra) => expandOne(META, { ...TREE, ...extra }, sceneExtra);
const boxes = out => out.nodes;
const right = n => n.x + n.w;
const assertLinesClear = out => linesClear(E, out, { clear: 1 });

describe('tree: 並べ方', () => {
  test('名前が決まる（root・1〜n・n.next・見出し head.*、線 root-n・n-next）', () => {
    const out = run({ heads: ['結論', '理由', '足すやり方'] });
    assert.deepEqual(out.nodes.map(n => n.id).sort(), [
      't.1', 't.1.next', 't.2', 't.2.next', 't.3', 't.3.next', 't.4', 't.4.next', 't.head.branch', 't.head.next', 't.head.root', 't.root',
    ]);
    assert.deepEqual(out.edges.map(e => e.id).sort(), ['t.1-next', 't.2-next', 't.3-next', 't.4-next', 't.root-1', 't.root-2', 't.root-3', 't.root-4']);
  });

  test('note（根拠）は理由の箱の中の右に寄せた字（aside。名前 n.note）で、別の箱にしない', () => {
    const out = run({ branches: REASONS });
    const n = byId(out.nodes);
    assert.deepEqual(out.nodes.map(x => x.id).sort(), ['t.1', 't.2', 't.3', 't.root']);
    assert.deepEqual(n['t.2'].aside, { id: 't.2.note', text: '20 件ごとに起動 43 秒' });
    assert.equal(out.edges.length, 3);
  });

  test('結論は濃紺の塗りで、枝より大きい（幅は area の 22% 以上・高さは max(150, 枝×1.4)）', () => {
    [run({}), run({ branches: REASONS })].forEach(out => {
      const n = byId(out.nodes), r = n['t.root'], b = n['t.1'];
      assert.equal(r.fill, 'ink');
      assert.ok(r.w >= Math.round(META.FIGURE_AREA[2] * 0.22), `結論の幅 ${r.w}`);
      assert.ok(r.h >= Math.max(150, b.h * 1.4) - 1, `結論の高さ ${r.h} / 枝 ${b.h}`);
      assert.equal(r.layout, undefined, '結論の字は真ん中のまま');
    });
  });

  test('理由の箱は横長（layout row）で字を左に寄せる。打ち手（next）の箱は塗らない', () => {
    const n = byId(run({}).nodes);
    [1, 2, 3, 4].forEach(i => {
      assert.equal(n[`t.${i}`].layout, 'row');
      assert.equal(n[`t.${i}`].fill, undefined);
      assert.equal(n[`t.${i}.next`].fill, undefined);
    });
  });

  test('next が 1 つも無ければ 2 列で、理由の箱を area の右の端まで伸ばす（厚みを含む）', () => {
    const area = META.FIGURE_AREA, n = byId(run({ branches: REASONS }).nodes);
    [1, 2, 3].forEach(i => assert.ok(Math.abs(right(n[`t.${i}`]) + DEPTH - (area[0] + area[2])) <= 1, `理由 ${i} の右端 ${right(n[`t.${i}`])}`));
    assert.ok(n['t.root'].w < n['t.1'].w, '結論の列が理由の列より広い');
  });

  test('既定の置き場所（ステージ）と、決めた置き場所に収まる（厚みを含む）', () => {
    assertInArea(boxes(run({})), META.FIGURE_AREA, DEPTH);
    const area = [100, 270, 1300, 600];
    assertInArea(boxes(run({ area, heads: ['結論', '理由', '足すやり方'] })), area, DEPTH);
    assertInArea(boxes(run({ branches: REASONS })), META.FIGURE_AREA, DEPTH);
  });

  test('箱どうしが重ならない（厚みを含めて 24px 以上空く）', () => {
    assertNoOverlap(boxes(run({ heads: ['結論', '理由', '足すやり方'] })), GAP, DEPTH);
    assertNoOverlap(boxes(run({ area: [100, 270, 1300, 600] })), GAP, DEPTH);
    assertNoOverlap(boxes(run({ branches: REASONS, heads: ['結論', '理由'] })), GAP, DEPTH);
    const six = Array.from({ length: 6 }, (_, i) => ({ title: `理由 ${i + 1}`, note: '根拠' }));
    assertNoOverlap(boxes(run({ branches: six })), GAP, DEPTH);
  });

  test('左に結論、右へ縦に理由（上から順）、理由の右に打ち手（同じ行）', () => {
    const n = byId(run({}).nodes);
    for (let i = 1; i <= 4; i++) {
      assert.ok(n[`t.${i}`].x > right(n['t.root']), `理由 ${i} が結論の右にない`);
      assert.ok(n[`t.${i}.next`].x > right(n[`t.${i}`]), `打ち手 ${i} が理由の右にない`);
      assert.equal(n[`t.${i}.next`].y, n[`t.${i}`].y);
      if (i > 1) assert.ok(n[`t.${i}`].y > n[`t.${i - 1}`].y);
    }
    const mid = (n['t.1'].y + n['t.4'].y + n['t.4'].h) / 2, rootMid = n['t.root'].y + n['t.root'].h / 2;
    assert.ok(Math.abs(mid - rootMid) < 1, '結論が理由の縦の真ん中にない');
  });

  // 元の 41.png は幹が結論の近く（結論と枝の間の 4 割ほど）。真ん中だと枝の横の線が短く、櫛に見えにくい
  test('幹（枝の線の縦の所）は結論の近く: 結論の右（厚みを含む）から列のあいだの 35% の所', () => {
    [run({}), run({ branches: REASONS })].forEach(out => {
      const n = byId(out.nodes), e = byId(out.edges), r = n['t.root'];
      const free = n['t.1'].x - right(r) - DEPTH, mx = right(r) + DEPTH + Math.round(free * 0.35);
      assert.equal(e['t.root-1'].via[0][0], mx);
      assert.equal(e['t.root-1'].via[1][0], mx);
    });
  });

  test('箱は字（と ✓ の分・右の根拠の字）より大きい（build の「箱が小さいかもしれない」が出ない）', () => {
    [run({}), run({ branches: REASONS })].forEach(out => out.nodes.filter(n => n.kind !== 'text').forEach(n => {
      const need = META.contentNeed(n, [{ text: n.label, size: n.size }], true, META.MARGIN, META.textUnits);
      assert.ok(need.w <= n.w + 1 && need.h <= n.h + 1, `${n.id}: 要る ${Math.round(need.w)}×${Math.round(need.h)} / ${n.w}×${n.h}`);
    }));
  });

  test('字が箱の高さの上限より高いときは、字に合わせて高くする', () => {
    const tall = [{ title: '一行目\n二行目\n三行目', sub: '小さい字' }, { title: 'B' }];
    const n = byId(run({ branches: tall }).nodes);
    const need = META.contentNeed(n['t.1'], [{ text: n['t.1'].label, size: n['t.1'].size }], true, META.MARGIN, META.textUnits);
    assert.ok(n['t.1'].h >= need.h, `高さ ${n['t.1'].h} / 要る ${Math.round(need.h)}`);
    assertNoOverlap(run({ branches: tall }).nodes, GAP, DEPTH);
  });

  test('結論から理由へは矢印の無い枝の線、理由から打ち手へは矢印。線はほかの箱を横切らない', () => {
    const out = run({});
    const e = byId(out.edges);
    assert.equal(e['t.root-1'].arrow, 'none');
    assert.equal(e['t.root-1'].from, 't.root');
    assert.equal(e['t.1-next'].arrow, undefined);
    assert.equal(e['t.1-next'].to, 't.1.next');
    assertLinesClear(out);
    assertLinesClear(run({ branches: REASONS }));
  });

  test('next の無い枝は打ち手の箱と線を作らない（全部無ければ 2 列）', () => {
    const out = run({ branches: [{ title: 'A' }, { title: 'B', next: 'b' }] });
    assert.deepEqual(out.nodes.map(n => n.id).sort(), ['t.1', 't.2', 't.2.next', 't.root']);
    const two = run({ branches: [{ title: 'A' }, { title: 'B' }] });
    assert.deepEqual(two.edges.map(e => e.id).sort(), ['t.root-1', 't.root-2']);
  });

  test('edit・omit が効く（打ち手を 1 つ消すと、その線も消える。根拠の字も名前で直せる）', () => {
    const out = run({ edit: { 't.2': { sub: '直した' } }, omit: ['t.4.next'] });
    const n = byId(out.nodes);
    assert.equal(n['t.2'].sub, '直した');
    assert.equal(n['t.4.next'], undefined);
    assert.ok(!out.edges.some(e => e.id === 't.4-next'));
    const noted = byId(run({ branches: REASONS, edit: { 't.1.note': { text: '土日は完走' } } }).nodes);
    assert.equal(noted['t.1'].aside.text, '土日は完走');
  });
});

describe('tree: データの間違い', () => {
  test('枝が多すぎる（6 個まで）', () => {
    const seven = Array.from({ length: 7 }, (_, i) => ({ title: `理由 ${i + 1}` }));
    assertFigureError(() => run({ branches: seven }), [SCENE_FILE, '図 t', 'branches は 6 個まで', '7 個']);
  });
  test('root・branches・title が無い', () => {
    assertFigureError(() => run({ root: undefined }), [SCENE_FILE, '図 t', 'root']);
    assertFigureError(() => run({ branches: [] }), [SCENE_FILE, '図 t', 'branches']);
    assertFigureError(() => run({ branches: [{ note: 'x' }] }), [SCENE_FILE, '図 t', 'branches[0]', 'title']);
  });
  // sub・next は字の箱になる。数や空の字は、字の無い箱や「5」の箱を黙って作る
  test('sub は文字、next は空でない文字か { label（空でない）, sub }（数・空の字はエラー）', () => {
    assertFigureError(() => run({ root: { label: 'R', sub: 5 } }), [SCENE_FILE, '図 t', 'root', 'sub', '文字']);
    assertFigureError(() => run({ branches: [{ title: 'a', sub: 7 }] }), [SCENE_FILE, '図 t', 'branches[0].sub', '文字']);
    assertFigureError(() => run({ branches: [{ title: 'a', next: { label: '' } }] }), [SCENE_FILE, '図 t', 'branches[0].next']);
    assertFigureError(() => run({ branches: [{ title: 'a', next: '' }] }), [SCENE_FILE, '図 t', 'branches[0].next']);
    assertFigureError(() => run({ branches: [{ title: 'a', next: { label: 'RAG', sub: 3 } }] }), [SCENE_FILE, '図 t', 'branches[0].next', 'sub', '文字']);
  });
  // 第 1 回の note は 3 列目の箱だった。{ label, sub } のまま書くと、黙って字にせず、next に移す直し方を出す
  test('note は根拠の字（空でない文字）。{ label, sub } で書くと、3 列目の箱は next に書くと出す', () => {
    assertFigureError(() => run({ branches: [{ title: 'a', note: { label: 'RAG', sub: '近さで' } }] }), [SCENE_FILE, '図 t', 'branches[0].note', '文字', 'next']);
    assertFigureError(() => run({ branches: [{ title: 'a', note: '' }] }), [SCENE_FILE, '図 t', 'branches[0].note']);
    assertFigureError(() => run({ branches: [{ title: 'a', note: 5 }] }), [SCENE_FILE, '図 t', 'branches[0].note', '文字']);
  });
  test('置き場所に入らない（幅・高さ）', () => {
    assertFigureError(() => run({ area: [100, 270, 700, 600] }), [SCENE_FILE, '図 t', '置き場所に入らない', '幅']);
    assertFigureError(() => run({ area: [100, 270, 1700, 260] }), [SCENE_FILE, '図 t', '置き場所に入らない', '高さ']);
  });
  test('heads の数が列の数と違う（next があれば 3、無ければ 2）', () => {
    assertFigureError(() => run({ heads: ['結論', '理由'] }), [SCENE_FILE, '図 t', 'heads', '3']);
    assertFigureError(() => run({ branches: REASONS, heads: ['結論', '理由', '打ち手'] }), [SCENE_FILE, '図 t', 'heads', '2']);
  });
});

describe('tree: 決まった動き', () => {
  const motionOf = (step, extra) => run(extra || { heads: ['結論', '理由', '足すやり方'] }, { steps: [{ caption: '一', motion: [step] }] }).steps[0];
  const atOf = (s, id) => s.motion.find(m => m.on === id && m.do !== 'ripple').at;

  test('reveal: 結論 → 最初と最後の枝の線が同時に伸びる（幹が上下へ一度に）→ 間の枝の線を上から → 理由を上から → 打ち手', () => {
    const s = motionOf({ do: 'reveal', on: 't', at: 0.3 });
    const at = id => atOf(s, id);
    assert.equal(at('t.root'), 0.3);
    assert.equal(at('t.root-1'), at('t.root-4'), '最初と最後の枝の線が同時に伸びない');
    assert.ok(at('t.root-2') > at('t.root-1') && at('t.root-3') > at('t.root-2'), '間の枝の線が上から順でない');
    for (let i = 1; i <= 4; i++) {
      assert.ok(at(`t.root-${i}`) < at(`t.${i}`), `線 ${i} が理由 ${i} より先に伸びない`);
      if (i > 1) assert.ok(at(`t.${i}`) > at(`t.${i - 1}`));
      assert.ok(at(`t.${i}.next`) > at('t.4'), `打ち手 ${i} が理由を全部出す前に出る`);
      assert.ok(at(`t.${i}-next`) < at(`t.${i}.next`));
    }
    assert.equal(s.motion.find(m => m.on === 't.root-1').do, 'grow');
    assert.equal(s.motion.find(m => m.on === 't.head.root').at, 0.3);
    assert.ok(atOf(s, 't.head.next') >= at('t.1-next'));
    assert.equal(s.set['t.root-1'], 'plain');
  });

  test('reveal: 根拠の字（n.note）は理由の箱と同じ拍に出る。only で後から出せる', () => {
    const s = motionOf({ do: 'reveal', on: 't' }, { branches: REASONS });
    [1, 2, 3].forEach(i => {
      const box = atOf(s, `t.${i}`), note = atOf(s, `t.${i}.note`);
      assert.ok(note >= box && note - box <= 0.2, `根拠 ${i} が箱と一緒に出ない（箱 ${box} / 根拠 ${note}）`);
    });
    const later = run({ branches: REASONS }, { steps: [
      { caption: '一', motion: [{ do: 'reveal', on: 't', only: ['t.root', 't.1', 't.2', 't.3'] }] },
      { caption: '二', motion: [{ do: 'reveal', on: 't', only: ['t.1.note', 't.2.note', 't.3.note'] }] },
    ] });
    assert.ok(!later.steps[0].motion.some(m => /\.note$/.test(m.on)), '一つ目の only で根拠が出る');
    assert.deepEqual(later.steps[1].motion.map(m => `${m.do} ${m.on}`).sort(), ['pop t.1.note', 'pop t.2.note', 'pop t.3.note']);
  });

  test('trace（to なし）: 結論は波紋だけ（✓ を付けない）。打ち手のある理由は済み、打ち手は今ここ', () => {
    const s = motionOf({ do: 'trace', on: 't' });
    assert.equal(s.set['t.root'], undefined, '結論に状態（done の ✓）が入る');
    assert.ok(s.motion.some(m => m.do === 'ripple' && m.on === 't.root'));
    for (let i = 1; i <= 4; i++) {
      assert.equal(s.set[`t.${i}`], 'done');
      assert.equal(s.set[`t.${i}.next`], 'active');
      assert.ok(s.delay[`t.${i}.next`] > s.delay[`t.${i}`]);
      assert.ok(s.motion.some(m => m.do === 'packet' && m.on === `t.root-${i}`));
    }
    assertTracedEdges(s, [1, 2, 3, 4].flatMap(i => [`t.root-${i}`, `t.${i}-next`]));
  });

  test('trace: 打ち手の無い理由は行き先（今ここ）', () => {
    const s = motionOf({ do: 'trace', on: 't' }, { branches: REASONS });
    assert.equal(s.set['t.root'], undefined);
    [1, 2, 3].forEach(i => assert.equal(s.set[`t.${i}`], 'active'));
    assertTracedEdges(s, ['t.root-1', 't.root-2', 't.root-3']);
  });

  test('trace（to: t.2）: 根から 2 つ目の葉だけ', () => {
    const s = motionOf({ do: 'trace', on: 't', to: 't.2' });
    assert.deepEqual(Object.keys(s.set).filter(k => !k.includes('-')).sort(), ['t.2', 't.2.next']);
    assert.ok(s.motion.every(m => !String(m.on).match(/t\.(1|3|4)/)));
    assertFigureError(() => motionOf({ do: 'trace', on: 't', to: 't.9' }), [SCENE_FILE, '図 t', 'to']);
  });

  test('trace の札の字（text）が線に収まらないと止まる（動きの 1/3・2/3 で札が箱に重なるため）。短い字とアイコンは通る', () => {
    assertFigureError(() => motionOf({ do: 'trace', on: 't', text: '資料を読んで渡します' }), [SCENE_FILE, '図 t', '札「資料を読んで渡します」', '収まらない']);
    motionOf({ do: 'trace', on: 't' });
  });

  // 列のあいだは上限（200px）で止まるので、area を広げても線は伸びない。その時は効く直し方（字を短く・アイコンだけ・edit の dx）だけを出す
  test('trace の札の字が、列のあいだの上限で収まらないときは、area を広げる直し方を出さない。edit の dx で箱を離すと通る', () => {
    const one = { area: [100, 270, 900, 600], branches: [{ title: '探す' }] };
    const tr = extra => expandOne(META, { ...TREE, ...one, ...extra }, { steps: [{ caption: '一', motion: [{ do: 'trace', on: 't', text: 'ベクトルの検索' }] }] });
    const err = assertFigureError(() => tr({}), [SCENE_FILE, '図 t', '札「ベクトルの検索」', '線 root-1', '収まらない', 'アイコンだけ', 'edit の dx']);
    assert.ok(!err.message.includes('area を広げる'), err.message);
    tr({ edit: { 't.1': { dx: 500 } } });
  });

  test('trace の text（札の字）は文字（数などはエラー）', () => {
    assertFigureError(() => motionOf({ do: 'trace', on: 't', text: 5 }), [SCENE_FILE, '図 t', 'trace の text', '文字']);
  });

  test('build と同じ検証の通る部品だけになる（normalizeScene で秒数が決まる）', () => {
    const raw = { no: 1, title: '見出し', figures: [{ ...TREE }], steps: [{ caption: '一', motion: [{ do: 'reveal', on: 't' }] }, { caption: '二', motion: [{ do: 'trace', on: 't' }] }] };
    const sc = META.normalizeScene(raw, SCENE_FILE);
    sc.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
    assert.ok(sc.dur > 5 && sc.dur < 20, `場面 ${sc.dur} 秒`);
    const noted = META.normalizeScene({ ...raw, figures: [{ ...TREE, branches: REASONS }] }, SCENE_FILE);
    noted.steps.forEach(st => st.motion.forEach(m => assert.ok(META.MOTIONS.includes(m.do))));
  });
});
