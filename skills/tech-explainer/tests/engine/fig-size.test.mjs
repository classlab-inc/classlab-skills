// 図の大きさ（figures の size）のテスト。型の layout は基準の大きさで並べ、仕組み（engine/figures.js と engine/figsize.js）が
// 並べた結果の外形を見て、area に入る最大の倍率（上限 LIMIT.max・字は LIMIT.font まで）で位置・箱・字を一律に大きくする（size: 'auto'。既定）。
// 'fixed' は基準のまま、数は倍率（1 以上）。線の太さ・厚み・余白の決まり（MARGIN・fromGap・toGap）は大きくしない。大きくするだけなので、
// 基準で守れていた「area に収まる・箱どうしが離れる」は倍率を掛けても守れる。trace の札（packet）の字も同じ倍率
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { engine, scene, plain, SCENE_FILE } from '../helpers/engine.mjs';
import { byId, assertInArea, assertNoOverlap, assertFigureError, edgeGeometries, gapOf } from '../helpers/figures.mjs';

const AREA = [100, 300, 1200, 500];
// 横 1 列に箱を 500px おきに並べ、隣どうしを線（上に横の札「読む」）でつなぐ型。trace はアイコンの札を流す
const PROBE = {
  keys: ['items', 'big'],
  traceKeys: ['text'],
  layout(fig, ctx) {
    const A = ctx.area, items = fig.items || ['a', 'b'];
    const nodes = items.map((name, i) => ({ id: name, kind: 'box', x: A.x + i * 500, y: A.y + 60, w: 200, h: 100, label: name.toUpperCase(), ...(fig.big ? { size: fig.big } : {}) }));
    const edges = items.slice(1).map((name, i) => ({ id: `${items[i]}-${name}`, from: items[i], to: name, label: '読む', labelPos: 'above' }));
    return { nodes, edges };
  },
  trace(fig, parts, opt, ctx) {
    const tok = opt.text ? { text: opt.text } : { icon: 'arrow' };
    ctx.fitPacket(parts, parts.edges.map(e => e.id), tok);
    return [{ items: parts.edges.flatMap(e => [{ do: 'packet', on: e.id, dur: 1, ...tok }, { do: 'grow', on: e.id, dur: 1 }, { do: 'set', on: e.id, to: 'active' }]) }];
  },
};
// 箱の項目を一通り持つ型（大きさを掛ける項目と掛けない項目を見る）
const PARTS = {
  keys: [],
  layout(fig, ctx) {
    const { x, y } = ctx.area;
    return {
      nodes: [
        { id: 'a', kind: 'box', x, y: y + 40, w: 240, h: 140, label: 'A', sub: '下の字', icon: 'database', tag: '札', radius: 20, aside: { id: 'a.note', text: '右の字' } },
        { id: 'b', kind: 'box', x: x + 440, y: y + 40, w: 240, h: 140, label: 'B', subSize: 26, lines: [{ id: 'b.1', text: '行' }], lineSize: 26, iconSize: 50, icon: 'server' },
        { id: 't', kind: 'text', x, y: y + 230, w: 200, h: 36, label: '字だけ', size: 26 },
        { id: 's', kind: 'span', x: x + 440, y: y + 240, w: 240, h: 24, label: '帯' },
        { id: 'ax', kind: 'arrow', from: [x + 800, y + 250], to: [x + 900, y + 250] },
      ],
      edges: [
        { id: 'a-b', from: 'a', to: 'b', fromShift: 10, toShift: -10, fromGap: 12, label: '読む' },
        { id: 'b-a', from: 'b', to: 'a', via: [[x + 560, y + 210], [x + 120, y + 210]], fromSide: 'b', toSide: 'b', arrow: 'none' },
        { id: 'a-b2', from: 'a', to: 'b', curve: 30, arrow: 'none', fromSide: 't', toSide: 't' },
      ],
    };
  },
};

function setup() {
  const E = engine();
  E.EP.figures.register('probe', PROBE);
  E.EP.figures.register('parts', PARTS);
  const run = (fig, extra) => plain(E.META.expandFigures(scene({ figures: [{ id: 'p', type: 'probe', area: AREA, ...fig }], ...extra }), SCENE_FILE));
  return { ...E, FS: E.EP.figsize, run };
}
// 座標は整数の px に丸める（端数のある箱は pop の途中のコマの描き方が撮るたびに変わる）ので、比べるときは 0.5px まで許す
const near = (a, b, what) => assert.ok(Math.abs(a - b) <= 0.5, `${what}: ${a} と ${b}`);
const nearPts = (a, b, what) => { assert.equal(a.length, b.length, what); a.forEach((p, i) => { near(p[0], b[i][0], `${what}[${i}].x`); near(p[1], b[i][1], `${what}[${i}].y`); }); };
const partsOf = out => ({ nodes: out.nodes, edges: out.edges, steps: out.steps }); // 置き換えた結果（場面に書いた figures はそのまま残る）
const depthOf = META => (META.DEPTH && META.DEPTH.on ? META.DEPTH.size : 0);
const scaleOf = (out, base) => byId(out.nodes)['p.a'].w / byId(base.nodes)['p.a'].w;

describe('図の大きさ: size の書き方', () => {
  test('size は図の共通の項目（auto・fixed・倍率の数）。上限は 1.6 倍で、字は LIMIT.font px まで', () => {
    const { FS } = setup();
    assert.equal(FS.LIMIT.max, 1.6);
    assert.ok(FS.LIMIT.font >= 48 && FS.LIMIT.font < 64, `字の上限 ${FS.LIMIT.font}px は箱の字 30px の 1.6 倍以上・見出し 64px 未満`);
  });

  test('fixed は型の並べたまま（大きさの項目を足さない）', () => {
    const { run } = setup();
    const out = run({ size: 'fixed' }), n = byId(out.nodes), e = byId(out.edges);
    assert.deepEqual([n['p.a'].x, n['p.a'].y, n['p.a'].w, n['p.a'].h], [100, 360, 200, 100]);
    assert.equal(n['p.a'].size, undefined);
    assert.equal(e['p.a-b'].labelSize, undefined);
  });

  test('倍率の数は、その倍に大きくする（位置・箱・字。字は小数を切り捨て、座標は整数の px）', () => {
    const { run } = setup();
    const base = run({ size: 'fixed' }), out = run({ size: 1.25 }), n = byId(out.nodes), b = byId(base.nodes);
    assert.equal(scaleOf(out, base), 1.25);
    assert.equal(n['p.a'].h, 125);
    near(n['p.b'].x - n['p.a'].x, (b['p.b'].x - b['p.a'].x) * 1.25, '箱のあいだ');
    assert.equal(n['p.a'].size, 37);                       // 30 × 1.25 = 37.5
    assert.equal(byId(out.edges)['p.a-b'].labelSize, 30); // 線の横の札 24 × 1.25
    const s = run({ size: 1.13 });                         // 端数の出る倍率でも、座標と大きさは整数
    s.nodes.forEach(m => ['x', 'y', 'w', 'h'].forEach(k => assert.ok(Number.isInteger(m[k]), `${m.id}.${k} ${m[k]}`)));
  });

  test('間違った size は、図の id と書ける値を含むエラーで止まる', () => {
    const { run } = setup();
    [0.8, 0, -1, 'big', NaN, [1.2]].forEach(v => assertFigureError(() => run({ size: v }), [SCENE_FILE, '図 p', 'size', 'auto', 'fixed']));
  });

  test('倍率の数で area に入らないときは、入る倍率を添えて止まる', () => {
    const { run } = setup();
    const e = assertFigureError(() => run({ size: 3 }), [SCENE_FILE, '図 p', 'size', '置き場所に入らない']);
    assert.match(e.message, /約 \d\.\d+ 倍まで/);
  });
});

describe('図の大きさ: auto（既定）', () => {
  test('中身が少なければ、上限の倍率まで大きくする（size を省いたときも同じ）', () => {
    const { run, FS } = setup();
    const base = run({ size: 'fixed' }), auto = run({ size: 'auto' }), def = run({});
    assert.equal(scaleOf(auto, base), FS.LIMIT.max);
    assert.deepEqual(partsOf(def), partsOf(auto));
    assert.equal(byId(auto.nodes)['p.a'].size, 48); // 30 × 1.6
  });

  test('大きくしても area に収まり（厚みと線の札を含む）、箱どうしは基準より離れる', () => {
    const { run, META, EP } = setup();
    const out = run({}), depth = depthOf(META);
    assertInArea(out.nodes, AREA, depth);
    assertNoOverlap(out.nodes, META.MARGIN.gap, depth);
    edgeGeometries({ META, EP }, out).forEach(({ e, label }) => {
      const [x, y, w, h] = AREA;
      assert.ok(label.x >= x && label.y >= y && label.x + label.w <= x + w && label.y + label.h <= y + h, `${e.id} の札が area の外`);
    });
  });

  test('型が area を 1/k に縮めた置き場所で並べたものを、area の左上から k 倍にする（型の寄せ方を保つ）', () => {
    const { run } = setup();
    const n = byId(run({}).nodes);
    assert.equal(n['p.a'].x, AREA[0]);             // 型は area の左の端から並べる
    near(n['p.a'].y, AREA[1] + 60 * 1.6, 'p.a の y'); // 型は area の上の端から 60px 下に並べる
    near(n['p.b'].x, AREA[0] + 500 * 1.6, 'p.b の x');
  });

  test('置き場所に合わせて箱を広げる型（tree など）も、縮めた置き場所で並べ直すので大きくなる', () => {
    const { META, EP } = setup();
    // area の幅いっぱいに箱を広げる型: 外形はいつも area いっぱいなので、外形だけを見ると大きくできない
    EP.figures.register('stretch', { layout: (fig, ctx) => {
      const A = ctx.area, w = (A.w - 2 * ctx.gap - ctx.depth) / 3;
      if (w < 240) ctx.fail(`置き場所に入らない（幅。箱 3 つに約 ${240 * 3 + 2 * ctx.gap + ctx.depth}px 要る / area の幅 ${A.w}px）`);
      return { nodes: [0, 1, 2].map(i => ({ id: `${i + 1}`, kind: 'box', x: A.x + i * (w + ctx.gap), y: A.y, w, h: 100, label: '箱' })), edges: [] };
    } });
    const out = k => byId(plain(META.expandFigures(scene({ figures: [{ id: 's', type: 'stretch', area: [100, 300, 1000, 500], size: k }] }), SCENE_FILE)).nodes);
    const base = out('fixed'), auto = out('auto');
    assert.equal(base['s.1'].size, undefined);
    const k = auto['s.1'].h / base['s.1'].h;
    // 箱が 240px より狭くなると型が止めるので、縮めた置き場所の幅は 240×3＋2×32＋8＝792px まで（1000 / 792 ≒ 1.26 倍）
    assert.ok(k > 1.2 && k <= 1000 / 792 + 0.01, `倍率 ${k}`);
    assert.equal(auto['s.1'].size, Math.floor(30 * k + 1e-9));
    const right = auto['s.3'].x + auto['s.3'].w;
    assert.ok(right <= 1100 - 8 + 0.05 && right >= 1100 - 8 - 12, `右の端 ${right}（area いっぱい）`);
  });

  test('中身が多くて area いっぱいなら、今の大きさのまま（縮めない）', () => {
    const { run } = setup();
    const full = { items: ['a', 'b', 'c'], area: [100, 300, 1208, 300] }; // 500×2＋200＋厚み 8 ＝ 1208
    assert.deepEqual(partsOf(run(full)), partsOf(run({ ...full, size: 'fixed' })));
  });

  test('字が大きい図は、いちばん大きい字が LIMIT.font を超えない倍率まで', () => {
    const { run, FS } = setup();
    const base = run({ size: 'fixed', big: 50 }), out = run({ big: 50 });
    const k = scaleOf(out, base);
    assert.ok(k > 1 && k < FS.LIMIT.max, `倍率 ${k}`);
    assert.ok(byId(out.nodes)['p.a'].size <= FS.LIMIT.font);
  });

  test('area の中に自分の箱を置いた場面では、図がその箱に近づかない倍率まで（箱と箱の 24px）', () => {
    const { run, META } = setup();
    const mine = { id: 'mine', kind: 'box', state: 'plain', x: 900, y: 360, w: 200, h: 100, label: '自分' };
    const base = run({ size: 'fixed' }, { nodes: [mine] }), out = run({}, { nodes: [mine] });
    const k = scaleOf(out, base), b = byId(out.nodes)['p.b'], depth = depthOf(META);
    assert.ok(k > 1 && k < 1.6, `倍率 ${k}`);
    assert.ok(b.x + b.w + depth <= mine.x - META.MARGIN.gap + 0.5, `p.b の右の端 ${b.x + b.w + depth}`);
  });

  // auto の倍率を図 1 つずつ、ほかの図を外した場面で決めていたので、場面に図が 2 つあると大きくした図どうしが重なった
  // （2026-12-10 のレビュー: gitgraph 2 つで fixed は最小すき間 47px、auto は -82px）。先に書いた図から順に決め、
  // ほかの図の箱（決めた図は決めた大きさ、まだの図は基準）も、自分で書いた箱と同じに近づかない
  test('場面に図が 2 つあると、大きくしても図どうしが重ならない（基準のすき間か 24px の狭いほうを保つ）', () => {
    const { META, EP } = setup();
    const depth = depthOf(META), FR = ['text', 'icon', 'logo'];
    const rect = n => ({ x: n.x, y: n.y, w: n.w + (FR.includes(n.kind) ? 0 : depth), h: n.h + (FR.includes(n.kind) ? 0 : depth) });
    const minGap = (out, a, b) => {
      const of = id => out.nodes.filter(n => n.id.startsWith(`${id}.`) && typeof n.w === 'number').map(rect);
      return Math.min(...of(a).flatMap(x => of(b).map(y => gapOf(x, y))));
    };
    const two = (figs, size) => plain(META.expandFigures(scene({ figures: figs.map(f => (size ? { ...f, size } : f)) }), SCENE_FILE));
    // 置き場所が 100px 重なる 2 つの probe（右の図は左の図の置き場所の右の端にかかる）
    const probes = [{ id: 'p', type: 'probe', area: [100, 300, 1200, 500] }, { id: 'q', type: 'probe', area: [900, 300, 900, 500] }];
    const fixed = minGap(two(probes, 'fixed'), 'p', 'q'), auto = two(probes);
    assert.ok(fixed > META.MARGIN.gap, `基準のすき間 ${fixed}`);
    assert.ok(minGap(auto, 'p', 'q') >= META.MARGIN.gap - 0.5, `大きくしたすき間 ${minGap(auto, 'p', 'q')}`);
    assert.ok(byId(auto.nodes)['p.a'].w > 200, '左の図も大きくなる（基準のすき間の分まで）');
    // 実際の型（gitgraph 2 つ。レビューの形）
    const ev = [{ type: 'commit', branch: 'main', label: 'いま' }, { type: 'branch', branch: 'fix', from: 'main' }, { type: 'commit', branch: 'fix', label: '直す' }, { type: 'merge', branch: 'main', from: 'fix', label: '合わせる' }];
    const gits = [[100, 270, 900, 600], [900, 270, 940, 600]].map((area, i) => ({ id: `g${i + 1}`, type: 'gitgraph', area, branches: ['main', 'fix'], events: ev }));
    const g0 = minGap(two(gits, 'fixed'), 'g1', 'g2'), g1 = minGap(two(gits), 'g1', 'g2');
    assert.ok(g1 >= Math.min(g0, META.MARGIN.gap) - 0.5, `gitgraph 2 つ: 基準 ${g0.toFixed(1)}px → 大きくして ${g1.toFixed(1)}px`);
    // 1 つだけの場面は今までと同じ（ほかの図が無ければ、ほかの図の箱は見ない）
    assert.equal(scaleOf(two([{ ...probes[0], id: 'p' }]), two([{ ...probes[0], id: 'p' }], 'fixed')), EP.figsize.LIMIT.max);
  });

  // 倍率の数が置き場所でなく、ほかの見張り（自分の箱に近づく など）で止まっても「置き場所に入らない…area を広げる」と出ていた（2026-12-10 のレビュー）
  test('倍率の数で止まるときは、どの見張りで止まったかを文に入れる（置き場所・自分の箱に近づく）', () => {
    const { run } = setup();
    const room = assertFigureError(() => run({ size: 3 }), [SCENE_FILE, '図 p', 'size 3 では', '置き場所に入らない', '外形が置き場所からはみ出す', 'area を広げる']);
    assert.match(room.message, /約 \d\.\d+ 倍まで/);
    const mine = { id: 'mine', kind: 'box', state: 'plain', x: 900, y: 360, w: 200, h: 100, label: '自分' };
    const near = assertFigureError(() => run({ size: 1.5 }, { nodes: [mine] }), [SCENE_FILE, '図 p', 'size 1.5 では', 'mine', '近づく']);
    assert.match(near.message, /約 1\.\d+ 倍まで/);
    assert.doesNotMatch(near.message, /置き場所に入らない|area を広げる/);
  });

  test('edit は大きくしたあとに当たる（dx は px のまま、字の大きさは書いたまま）', () => {
    const { run } = setup();
    const out = run({ edit: { 'p.a': { dx: 10, size: 30 } } }), auto = run({});
    assert.equal(byId(out.nodes)['p.a'].x, byId(auto.nodes)['p.a'].x + 10);
    assert.equal(byId(out.nodes)['p.a'].size, 30);
  });
});

describe('図の大きさ: 掛ける項目と掛けない項目', () => {
  const runParts = size => {
    const { META } = setup();
    return plain(META.expandFigures(scene({ figures: [{ id: 'q', type: 'parts', area: [100, 270, 1500, 600], size }] }), SCENE_FILE));
  };

  test('箱: 位置・大きさ・字（label・sub・行）・アイコン・右の字・枠の札・角の丸みを同じ倍率で', () => {
    const base = byId(runParts('fixed').nodes), out = byId(runParts(1.5).nodes), ND = engine().EP.nodes;
    assert.equal(out['q.a'].w, 360);
    assert.equal(out['q.a'].size, 45);                                 // 既定の 30
    assert.equal(out['q.a'].subSize, 36);                              // 既定の 24
    assert.equal(out['q.a'].iconSize, Math.floor(ND.defaultIconSize(base['q.a']) * 1.5)); // 書いていないアイコンは基準の箱の既定の大きさから
    assert.equal(out['q.a'].aside.size, 36);                           // 右の字の既定 24
    assert.equal(out['q.a'].tagSize, 36);                              // 枠の札の既定 24
    assert.equal(out['q.a'].radius, 30);
    assert.equal(out['q.b'].subSize, 39);
    assert.equal(out['q.b'].lineSize, 39);
    assert.equal(out['q.b'].iconSize, 75);
    assert.equal(out['q.b'].tagSize, undefined);                       // 札の無い箱には足さない
    assert.equal(out['q.t'].size, 39);
    assert.equal(out['q.s'].size, 39);                                 // 帯の既定の 26
  });

  test('矢印（kind arrow）の端の点、線の via・fromShift・toShift・curve・札の字は掛け、fromGap・toGap は掛けない', () => {
    const base = runParts('fixed'), out = runParts(1.5);
    const bn = byId(base.nodes), on = byId(out.nodes), be = byId(base.edges), oe = byId(out.edges);
    const X = x => on['q.a'].x + (x - bn['q.a'].x) * 1.5, Y = y => on['q.a'].y + (y - bn['q.a'].y) * 1.5;
    nearPts([on['q.ax'].from, on['q.ax'].to], [bn['q.ax'].from, bn['q.ax'].to].map(([x, y]) => [X(x), Y(y)]), '矢印の端');
    assert.equal(on['q.ax'].width, undefined);                         // 線の太さは掛けない
    nearPts(oe['q.b-a'].via, be['q.b-a'].via.map(([x, y]) => [X(x), Y(y)]), 'via');
    assert.deepEqual([oe['q.a-b'].fromShift, oe['q.a-b'].toShift, oe['q.a-b'].fromGap], [15, -15, 12]);
    assert.equal(oe['q.a-b2'].curve, 45);
    assert.equal(oe['q.a-b'].labelSize, 31);                           // 線に乗る丸札の既定 21
    assert.equal(oe['q.b-a'].labelSize, undefined);                    // 札の無い線には足さない
  });
});

describe('図の大きさ: 型の reveal・trace は基準の大きさの形を受け取る', () => {
  test('型が自分の定数で場所を見分けても（帯と箱の左の端が 16px）、大きくした図で同じ動きになる。ctx.final も基準の大きさ', () => {
    const { META, EP } = setup();
    let finalW = null;
    EP.figures.register('band', {
      layout: (fig, ctx) => ({ nodes: [{ id: 'g', kind: 'frame', x: ctx.area.x, y: ctx.area.y, w: 300, h: 160 },
        { id: '1', kind: 'box', x: ctx.area.x + 16, y: ctx.area.y + 30, w: 200, h: 100, label: '箱' }], edges: [] }),
      reveal: (fig, parts) => [{ items: parts.nodes.filter(n => n.kind === 'frame' && parts.nodes.some(b => b.id === '1' && b.x - n.x === 16)).map(n => ({ do: 'pop', on: n.id })) },
        { items: [{ do: 'pop', on: '1' }] }],
      trace: (fig, parts, opt, ctx) => { finalW = ctx.final.nodes.find(n => n.id === '1').w; return [{ items: [{ do: 'set', on: '1', to: 'active' }] }]; },
    });
    const run = size => plain(META.expandFigures(scene({ figures: [{ id: 'b', type: 'band', area: [100, 300, 900, 400], size }],
      steps: [{ caption: '出します。', motion: [{ do: 'reveal', on: 'b' }] }, { caption: 'たどります。', motion: [{ do: 'trace', on: 'b' }] }] }), SCENE_FILE));
    const base = run('fixed'), out = run(1.5);
    assert.equal(byId(out.nodes)['b.1'].w, 300);
    assert.deepEqual(out.steps[0].motion.map(m => [m.on, m.at]), base.steps[0].motion.map(m => [m.on, m.at]));
    assert.equal(finalW, 200);
  });
});

describe('図の大きさ: trace の札（packet）', () => {
  test('大きくした図の trace の札は、字の大きさ size（24 × 倍率）を持つ。基準のままなら持たない', () => {
    const { run } = setup();
    const step = { caption: 'たどります。', motion: [{ do: 'trace', on: 'p' }] };
    const pk = out => out.steps[0].motion.find(m => m.do === 'packet');
    assert.equal(pk(run({}, { steps: [step] })).size, 38);
    assert.equal(pk(run({ size: 'fixed' }, { steps: [step] })).size, undefined);
  });

  test('札の見張り（ctx.fitPacket）は大きくした札の幅で見る', () => {
    const { run } = setup();
    const step = text => ({ caption: 'たどります。', motion: [{ do: 'trace', on: 'p', text }] });
    // 基準で収まる字は、大きくしても収まる（線も札も同じ倍率で伸びる）
    assert.doesNotThrow(() => run({}, { steps: [step('読む')] }));
    // 基準で収まらない字は、大きくしても収まらない
    assertFigureError(() => run({}, { steps: [step('とても長い札の字です')] }), ['札「とても長い札の字です」', '収まらない']);
  });

  test('normalizeScene のあとも build の検証が通る（packet の size は書ける項目）', () => {
    const { META } = setup();
    assert.ok(META.MOTION_KEYS.packet.includes('size'));
  });
});

// auto は、型が area に合わせて決めていた形を崩す倍率を選ばない（見本で、丸が小さくなって字の余白が足りなくなった・ロードマップの段差が
// ほぼ平らになった・幅のそろっていた表がばらばらになった）。倍率の数（size: 1.3 など）は書いた倍率のまま（入るかだけを見る）
describe('図の大きさ: auto は型の形を保つ', () => {
  // 丸の直径を area の高さから決める型（matrix の強調の丸と同じ作り）。丸の字は短く、下の area では丸に字の 1.1 倍ほどの広さがある
  const RING = {
    keys: [],
    layout(fig, ctx) {
      const A = ctx.area, D = Math.floor(Math.min(240, A.h - 40)), need = ctx.need({ label: 'rerank', size: 26, shape: 'circle', check: false }).w;
      if (D < need) ctx.fail(`置き場所に入らない（丸に約 ${need}px 要る / ${D}px）`);
      return { nodes: [{ id: 'c', kind: 'box', shape: 'circle', x: A.x, y: A.y + 20, w: D, h: D, label: 'rerank', size: 26 },
        { id: 'b', kind: 'box', x: A.x + 400, y: A.y + 20, w: 200, h: 100, label: 'B' }], edges: [] };
    },
  };
  // 2 つの箱を右上がりに並べる型（timeline のロードマップと同じ作り）: 上がり幅は箱の高さの半分まで、置き場所が低ければ減らす
  const stair = keep => ({
    keys: [],
    layout(fig, ctx) {
      const A = ctx.area, h = 100, rise = Math.max(0, Math.min(h / 2, A.h - h - ctx.depth));
      if (A.h < h + ctx.depth) ctx.fail('置き場所に入らない（高さ）');
      const y0 = A.y + A.h - ctx.depth - h;
      return { nodes: [{ id: '1', kind: 'box', x: A.x, y: Math.round(y0), w: 200, h, label: '一' }, { id: '2', kind: 'box', x: A.x + 400, y: Math.round(y0 - rise), w: 200, h, label: '二' }], edges: [] };
    },
    ...(keep ? { keep: parts => { const [a, b] = ['1', '2'].map(id => parts.nodes.find(n => n.id === id)); return { rise: (a.y - b.y) / a.h }; } } : {}),
  });
  function setupShape() {
    const E = setup();
    E.EP.figures.register('ring', RING);
    E.EP.figures.register('stair', stair(false));
    E.EP.figures.register('stair-keep', stair(true));
    const go = (type, area, size) => byId(plain(E.META.expandFigures(scene({ figures: [{ id: 'f', type, area, size }] }), SCENE_FILE)).nodes);
    return { ...E, go };
  }
  const roomOf = (META, n) => { const r = META.contentNeed(n, [{ text: n.label, size: n.size }], false, META.MARGIN, META.textUnits); return Math.min(n.w / r.w, n.h / r.h); };

  test('字の入る広さ（箱 ÷ 字に要る大きさ）を、基準か LIMIT.room の小さいほうより下げない。基準で余裕の少ない丸は小さくしない', () => {
    const { go, META, FS } = setupShape();
    const area = [100, 300, 1200, 210], base = go('ring', area, 'fixed'), auto = go('ring', area, 'auto'); // 丸は 170px（字に要るのは約 156px）
    const r0 = roomOf(META, base['f.c']), r1 = roomOf(META, auto['f.c']);
    assert.ok(r0 < FS.LIMIT.room, `基準の広さ ${r0}（この確かめは基準の余裕が LIMIT.room より少ない丸で見る）`);
    assert.ok(r1 >= r0 * (1 - FS.SHAPE_TOL.room), `字の入る広さ ${r1.toFixed(3)}（基準 ${r0.toFixed(3)}）`);
    assert.ok(auto['f.c'].w >= base['f.c'].w * (1 - FS.SHAPE_TOL.room), `丸の直径 ${auto['f.c'].w}（基準 ${base['f.c'].w}）`);
  });

  test('型の keep が返す比（段差など）を、基準より下げない。keep の無い型は段差がつぶれる倍率も選ぶ（keep が要る理由）', () => {
    const { go } = setupShape();
    const area = [100, 300, 1200, 160], rise = n => (n['f.1'].y - n['f.2'].y) / n['f.1'].h;
    const base = go('stair-keep', area, 'fixed');
    assert.equal(rise(base), 0.5);
    assert.ok(rise(go('stair', area, 'auto')) < 0.3, '型が keep を返さないと、縮めた置き場所で段差が減る');
    const kept = go('stair-keep', area, 'auto');
    assert.ok(rise(kept) >= rise(base) - 0.01, `段差 ${rise(kept)}（基準 ${rise(base)}）`);
  });

  test('倍率の数は、形の見張りをしない（書いた倍率のまま。入るかだけを見る）', () => {
    const { go } = setupShape();
    const n = go('stair-keep', [100, 300, 1200, 160], 1.3);
    assert.equal(n['f.1'].h, 130);
  });

  test('表（kind table）は、中の余白の倍率 padScale も同じ倍率で持つ（表の下に空きが出ない）。基準のままなら持たない', () => {
    const { META, EP } = setup();
    const lines = [{ id: 'r.1', text: 'id' }, { id: 'r.2', text: '氏名' }, { id: 'r.3', text: '電話' }];
    EP.figures.register('tbl', { layout: (fig, ctx) => {
      const need = ctx.need({ kind: 'table', label: '入居者', size: 28, lines, lineSize: 24, check: false });
      return { nodes: [{ id: 'r', kind: 'table', x: ctx.area.x, y: ctx.area.y, w: need.w + 40, h: need.h, label: '入居者', size: 28, lineSize: 24, lines }], edges: [] };
    } });
    const run = size => byId(plain(META.expandFigures(scene({ figures: [{ id: 't', type: 'tbl', area: [100, 300, 1200, 500], size }] }), SCENE_FILE)).nodes)['t.r'];
    assert.equal(run('fixed').padScale, undefined);
    const big = run(1.5), need = META.contentNeed(big, [{ text: big.label, size: big.size }], false, META.MARGIN, META.textUnits);
    assert.equal(big.padScale, 1.5);
    assert.ok(Math.abs(big.h - need.h) <= 6, `表の高さ ${big.h} と中身 ${need.h.toFixed(1)}`);
  });
});

// 束（stack）の後ろの 2 枚のずれ（nodes.js の STACK: 14px × 2 枚）は、厚みと同じく大きくしない（nodes.js は w・h からこのずれを引いて手前の箱を描く）。
// 箱の w・h ごと k 倍にすると、手前の箱（線をつなぐ面）が 28×(k−1) px 余分に大きくなり、面の真ん中が隣の箱とずれた（2026-12-10 のレビュー）
describe('図の大きさ: 束（stack）の箱', () => {
  test('手前の箱（面）を k 倍にし、束のずれは基準のまま。戻す（unapply）と基準の大きさに戻る', () => {
    const { FS, EP } = setup(), off = EP.nodes.STACK.step * EP.nodes.STACK.count, area = { x: 100, y: 300, w: 1200, h: 500 };
    const base = { nodes: [{ id: 's', kind: 'box', x: 100, y: 360, w: 200 + off, h: 100 + off, label: 'S', stack: true },
      { id: 'b', kind: 'box', x: 600, y: 360, w: 200, h: 100, label: 'B' }], edges: [] };
    const big = byId(FS.apply(base, 1.5, area).nodes);
    assert.equal(big.s.w - off, big.b.w, '面の幅');
    assert.equal(big.s.h - off, big.b.h, '面の高さ');
    assert.equal(big.s.y, big.b.y, '面の上の端');
    const back = byId(FS.unapply(FS.apply(base, 1.5, area), 1.5, area).nodes);
    near(back.s.w, 200 + off, '戻した幅');
    near(back.s.h, 100 + off, '戻した高さ');
  });
});

describe('図の大きさ: 外形（bounds）', () => {
  test('箱（厚みを含む）・線の折れ点・線の札・枠の札の上の出っ張りを含む', () => {
    const { FS } = setup();
    const parts = {
      nodes: [{ id: 'a', kind: 'box', x: 100, y: 300, w: 200, h: 100, tag: '札' }, { id: 'b', kind: 'box', x: 500, y: 300, w: 200, h: 100 }],
      edges: [{ id: 'a-b', from: 'a', to: 'b', via: [[400, 350], [400, 600]] }],
    };
    const b = FS.bounds(parts, 8);
    assert.equal(b.x, 100);
    assert.ok(b.y <= 300 - 23, `枠の札は箱の上に 23px 出る（${b.y}）`);
    assert.equal(b.x + b.w, 708);
    assert.ok(b.y + b.h >= 600);
  });
});
